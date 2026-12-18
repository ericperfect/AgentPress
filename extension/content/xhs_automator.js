/**
 * AgentPress Xiaohongshu Content Script Automator (target=image)
 *
 * Semantic-label DOM automation with human-like randomized delays (250–650ms):
 * - Uploads multi-image 3:4 cards via DataTransfer into official `<input type="file">`
 * - Fills ≤20 char title & body text
 * - Resolves `#话题` tags via real autocomplete dropdown selection (clickable blue topics)
 * - Configures 内容设置 & 更多设置:
 *   加入合集 / 原创声明 / 内容类型声明 / 添加地点 / 关联活动 / 允许正文复制 / 定时发布
 * - Strictly Draft-Only / Fill-Only: supports "fill_only" (leaves page open for human review)
 *   or "draft" (clicks 暂存离开). Physically NEVER clicks the public publish button.
 */

(() => {
  if (window.__AGENTPRESS_XHS_LOADED__) return;
  window.__AGENTPRESS_XHS_LOADED__ = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const humanWait = (min = 260, max = 620) =>
    sleep(Math.floor(min + Math.random() * (max - min)));

  function base64ToFile(img) {
    const bin = atob(img.base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    const blob = new Blob([arr], { type: img.mimeType || "image/png" });
    return new File([blob], img.name || "card.png", { type: blob.type });
  }

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function setNativeInputValue(input, value) {
    const proto =
      input instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function waitForSelector(selector, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const el = document.querySelector(selector);
      if (el) return el;
      await sleep(250);
    }
    return null;
  }

  function isInsideEditor(el) {
    return Boolean(
      el &&
        el.closest(
          '[contenteditable="true"], .ProseMirror, .ql-editor, [class*="editor-content"], textarea, input'
        )
    );
  }

  function findElementsByExactOrPartialText(text, root = document, tags = "button, span, div, label, p, li, a") {
    const nodes = Array.from(root.querySelectorAll(tags));
    const exact = [];
    const partial = [];
    const targetNorm = String(text || "").replace(/\s+/g, "");
    for (const el of nodes) {
      const t = (el.textContent || "").trim();
      if (!t || t.length > 60) continue;
      const norm = t.replace(/\s+/g, "");
      if (t === text || norm === targetNorm) exact.push(el);
      else if (t.includes(text) || norm.includes(targetNorm)) partial.push(el);
    }
    // Prefer deepest leaf nodes
    const sortDeepest = (list) =>
      list.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length);
    return [...sortDeepest(exact), ...sortDeepest(partial)];
  }

  function findRowContainerByLabel(labelText) {
    const candidates = findElementsByExactOrPartialText(labelText, document, "span, div, label, p");
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      // Walk up at most 5 levels to find the setting row containing a control (switch/select/input/button/popover/svg)
      let cur = el;
      for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
        const hasControl = cur.querySelector(
          'input[type="checkbox"], [role="switch"], .d-switch, [class*="switch"], [class*="select"], [class*="dropdown"], [class*="popover"], [class*="trigger"], [class*="picker"], button, input'
        );
        const rect = cur.getBoundingClientRect();
        if (hasControl && rect.height > 20 && rect.height < 180) {
          return cur;
        }
        // Fallback for custom Vue card rows like 「加入合集 ... 选择合集 ⌄」
        const txt = (cur.textContent || "").trim();
        if (
          rect.width > 280 &&
          rect.height >= 36 &&
          rect.height < 160 &&
          txt.length < 120 &&
          (cur.querySelector("svg") || /选择|添加|未选/.test(txt))
        ) {
          return cur;
        }
        cur = cur.parentElement;
      }
    }
    return null;
  }

  function findCollectionTrigger(collectionRow) {
    const scope = collectionRow || document;
    const exactSel = findElementsByExactOrPartialText("选择合集", scope, "span, div, button, p").find(isVisible);
    if (exactSel) return exactSel.closest('[class*="trigger"], [class*="select"], [class*="popover"], button') || exactSel;
    if (!collectionRow) return null;
    // Right-hand clickable trigger inside 「加入合集」 card (e.g. when a collection is already selected)
    const rightCandidates = Array.from(collectionRow.querySelectorAll("div, span, button"))
      .filter((el) => {
        if (!isVisible(el)) return false;
        const t = (el.textContent || "").trim();
        if (!t || /加入合集|汇集系列/.test(t)) return false;
        const r = el.getBoundingClientRect();
        return r.left > collectionRow.getBoundingClientRect().left + collectionRow.getBoundingClientRect().width * 0.45;
      })
      .sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length);
    return rightCandidates[0] || collectionRow;
  }

  async function ensureSectionExpanded(sectionTitle) {
    const headers = findElementsByExactOrPartialText(sectionTitle, document, "div, span, p");
    for (const h of headers) {
      if (!isVisible(h)) continue;
      const parent = h.parentElement;
      if (!parent) continue;
      const expandBtn = findElementsByExactOrPartialText("展开", parent, "span, div, button")[0];
      if (expandBtn && isVisible(expandBtn)) {
        expandBtn.click();
        await humanWait(350, 600);
        return true;
      }
    }
    return false;
  }

  async function uploadImages(images) {
    if (!images || !images.length) return { uploaded: 0 };

    // Ensure we are on the 图文 (image) tab
    const imageTab = findElementsByExactOrPartialText("上传图文", document, "span, div, button")[0];
    if (imageTab && isVisible(imageTab)) {
      imageTab.click();
      await humanWait(300, 500);
    }

    const fileInput =
      (await waitForSelector('input[type="file"][accept*="image"]', 12000)) ||
      (await waitForSelector('input[type="file"]', 5000));
    if (!fileInput) {
      throw new Error("未找到小红书图片上传控件 (<input type='file'>)");
    }

    const dt = new DataTransfer();
    for (const img of images) {
      dt.items.add(base64ToFile(img));
    }
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));

    // Wait for editor screen (title input) to appear after image upload transitions the UI
    const titleInput = await waitForSelector(
      'input[placeholder*="标题"], input[placeholder*="填写标题"], input.d-text',
      25000
    );
    if (!titleInput) {
      throw new Error("图片已提交但未等到编辑页加载完成（请检查图片格式或网络）");
    }

    // Wait briefly for remaining card thumbnails to settle
    await sleep(Math.min(4500, 800 + images.length * 450));
    return { uploaded: images.length };
  }

  async function fillTitle(title) {
    if (!title) return false;
    const trimmed = title.trim().slice(0, 20);
    const input =
      document.querySelector('input[placeholder*="标题"]') ||
      document.querySelector('input[placeholder*="填写标题"]') ||
      document.querySelector('input[maxlength="20"]');
    if (!input) return false;
    input.focus();
    await humanWait(120, 260);
    setNativeInputValue(input, trimmed);
    await humanWait(200, 420);
    return true;
  }

  function findBodyEditor() {
    const editors = Array.from(
      document.querySelectorAll('.ql-editor, .tiptap.ProseMirror, [contenteditable="true"]')
    ).filter(isVisible);
    // Prefer the largest visible contenteditable box
    editors.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height);
    return editors[0] || null;
  }

  async function insertTextIntoEditor(editor, text) {
    editor.focus();
    // Use execCommand insertText so TipTap / Quill / ProseMirror updates internal state cleanly
    document.execCommand("insertText", false, text);
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  }

  async function fillBodyAndTags(content, explicitTags = []) {
    const editor = findBodyEditor();
    if (!editor) return { bodyFilled: false, tagsResolved: 0 };

    // Separate trailing #tag lines if explicitTags not separately supplied
    const lines = String(content || "").trim().split(/\r?\n/);

    let tags = Array.isArray(explicitTags) ? explicitTags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean) : [];
    const bodyLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^(#[^\s#]+\s*)+$/.test(trimmed)) {
        if (!tags.length) {
          const found = trimmed.match(/#([^\s#]+)/g) || [];
          tags.push(...found.map((t) => t.slice(1)));
        }
      } else {
        bodyLines.push(line);
      }
    }
    const cleanBody = bodyLines.join("\n").trim();

    editor.focus();
    document.execCommand("selectAll", false, null);
    document.execCommand("delete", false, null);
    await humanWait(180, 320);

    if (cleanBody) {
      await insertTextIntoEditor(editor, cleanBody);
      await humanWait(280, 500);
    }

    // Type each #topic and select ONLY from Xiaohongshu's real floating autocomplete popover
    // (never click the static gray recommended-tag pills below the editor, which append a
    // second blue tag without replacing the typed plain-text `#tag`).
    const isFloatingPopoverEl = (el) => {
      if (!el || !isVisible(el) || editor.contains(el)) return false;
      if (el.closest("#d-portal, .tippy-box, [role='listbox'], .ql-mention-list-container, [class*='mention'], [class*='suggest'], [class*='popover'], [class*='dropdown'], [class*='topic-list']")) {
        return true;
      }
      let cur = el;
      for (let d = 0; d < 6 && cur && cur !== document.body; d++) {
        const st = window.getComputedStyle(cur);
        if (st.position === "fixed" || (st.position === "absolute" && Number(st.zIndex || 0) >= 10)) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const findTopicAutocompleteItem = (tag) => {
      const direct = Array.from(
        document.querySelectorAll(
          '.ql-mention-list-item, [class*="mention"] li, [class*="suggest"] [class*="item"], [class*="topic-list"] [class*="item"], [class*="topic"] li, #d-portal [class*="item"], #d-portal li'
        )
      ).find((el) => isFloatingPopoverEl(el) && (el.textContent || "").includes(tag));
      if (direct) return direct;

      return findElementsByExactOrPartialText(`#${tag}`, document, "li, div, span").find(isFloatingPopoverEl) || null;
    };

    let tagsResolved = 0;
    if (tags.length) {
      await insertTextIntoEditor(editor, "\n\n");
      for (const tag of tags.slice(0, 10)) {
        await insertTextIntoEditor(editor, `#${tag}`);
        let popoverItem = null;
        for (let w = 0; w < 8 && !popoverItem; w++) {
          await sleep(160);
          popoverItem = findTopicAutocompleteItem(tag);
        }
        if (popoverItem && isVisible(popoverItem)) {
          popoverItem.click();
          tagsResolved++;
          await humanWait(280, 480);
          // Safety dedup: if Xiaohongshu appended a blue chip without replacing the preceding plain text `#tag`, strip that stray text node
          const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
          const plainNeedle = `#${tag}`;
          let tn;
          while ((tn = walker.nextNode())) {
            const parentEl = tn.parentElement;
            const isTopicChip = parentEl && (parentEl.matches("a, [data-topic], [class*='topic'], [class*='mention']") || parentEl.closest("a, [data-topic], [class*='topic'], [class*='mention']"));
            if (!isTopicChip && tn.nodeValue && tn.nodeValue.includes(plainNeedle)) {
              const nextSib = tn.nextSibling;
              const nextTxt = nextSib?.textContent || "";
              if (nextTxt.trim().startsWith(plainNeedle)) {
                tn.nodeValue = tn.nodeValue.replace(plainNeedle, "");
                editor.dispatchEvent(new InputEvent("input", { bubbles: true }));
                break;
              }
            }
          }
        } else {
          await insertTextIntoEditor(editor, " ");
          await humanWait(180, 340);
        }
      }
    }

    return { bodyFilled: true, tagsTotal: tags.length, tagsResolved };
  }

  async function toggleSwitchInRow(labelText, targetState) {
    if (typeof targetState !== "boolean") return { skipped: true };
    const row = findRowContainerByLabel(labelText);
    if (!row) return { ok: false, reason: `未找到「${labelText}」开关行` };

    const checkbox = row.querySelector('input[type="checkbox"]');
    const switchEl =
      row.querySelector('[role="switch"], .d-switch, [class*="switch"]') || checkbox;
    if (!switchEl) return { ok: false, reason: `未找到「${labelText}」开关控件` };

    const isChecked = () => {
      if (checkbox) return Boolean(checkbox.checked);
      const aria = switchEl.getAttribute("aria-checked");
      if (aria !== null) return aria === "true";
      const cls = switchEl.className || "";
      return !/\bunchecked\b/i.test(cls) && /\b(checked|is-checked|active|on|open)\b/i.test(cls);
    };

    const findOriginalModal = () => {
      const specific = Array.from(
        document.querySelectorAll('.originalContainer, .d-modal, [role="dialog"], [class*="modal-content"]')
      );
      const portalEl = document.getElementById("d-portal");
      const candidates = [
        ...specific,
        ...(portalEl ? Array.from(portalEl.querySelectorAll("div")) : []),
      ];
      return candidates.find((m) => {
        if (!m || !isVisible(m)) return false;
        const r = m.getBoundingClientRect();
        return r.width > 180 && r.height > 80 && /原创|声明|同意|协议/.test(m.textContent || "");
      });
    };

    const diag = { triedSwitch: [], modalFound: false, boxTicked: false, confirmClicked: false };

    if (isChecked() !== targetState) {
      row.scrollIntoView({ behavior: "instant", block: "center" });
      await sleep(150);

      // Delight UI places decorative .d-switch-simulator before <input type="checkbox"> (which actually
      // owns the click/change listener on top via opacity:0 overlay). Always try <input> first, then
      // switch root, then simulator — stopping as soon as state flips OR the agreement modal opens.
      const simEl = switchEl.querySelector('.d-switch-simulator, [class*="simulator"], [class*="core"]');
      const switchTargets = [];
      for (const el of [checkbox, switchEl, simEl]) {
        if (el && !switchTargets.includes(el)) switchTargets.push(el);
      }

      let modal = null;
      for (const target of switchTargets) {
        diag.triedSwitch.push(target.tagName + (target.className ? `.${String(target.className).trim().split(/\s+/)[0]}` : ""));
        target.click();
        for (let w = 0; w < 6; w++) {
          await sleep(160);
          modal = findOriginalModal();
          if (modal || isChecked() === targetState) break;
        }
        if (modal || isChecked() === targetState) break;
      }

      if (modal) {
        diag.modalFound = true;
        const isBtnDisabled = (btn) =>
          !btn ||
          Boolean(btn.disabled) ||
          btn.getAttribute("aria-disabled") === "true" ||
          btn.classList.contains("disabled") ||
          btn.classList.contains("d-button-disabled") ||
          btn.classList.contains("is-disabled");

        const findConfirmBtn = (requireEnabled = true) => {
          const labels = ["声明原创", "确认声明", "同意并声明", "确定", "确认"];
          for (const txt of labels) {
            const direct = findElementsByExactOrPartialText(txt, modal, "button, [role='button']").find(
              (b) => isVisible(b) && (!requireEnabled || !isBtnDisabled(b))
            );
            if (direct) return direct;
            const nested = findElementsByExactOrPartialText(txt, modal, "div, span").find((el) => {
              const btn = el.closest("button, [role='button']");
              return isVisible(el) && btn && (!requireEnabled || !isBtnDisabled(btn));
            });
            if (nested) return nested.closest("button, [role='button']") || nested;
          }
          return null;
        };

        const checkboxWrap =
          modal.querySelector(".d-checkbox, [role='checkbox']") ||
          findElementsByExactOrPartialText("我已阅读", modal, "label, div, span")
            .find(isVisible)
            ?.closest(".d-checkbox, label, div");
        const simulator = checkboxWrap?.querySelector(".d-checkbox-simulator, [class*='simulator']");
        const innerInput =
          checkboxWrap?.querySelector('input[type="checkbox"]') ||
          modal.querySelector('input[type="checkbox"]');

        const isBoxTicked = () => {
          if (findConfirmBtn(true)) return true;
          if (innerInput?.checked) return true;
          if (simulator) {
            const sCls = simulator.className || "";
            if (!/\bunchecked\b/i.test(sCls)) return true;
          }
          const wCls = checkboxWrap?.className || "";
          return !/\bunchecked\b/i.test(wCls) && /\b(checked|is-checked|active|selected)\b/i.test(wCls);
        };

        // Same Delight UI order: try real <input type="checkbox"> first, then wrapper, then simulator
        const tickTargets = [];
        for (const el of [innerInput, checkboxWrap, simulator]) {
          if (el && !tickTargets.includes(el)) tickTargets.push(el);
        }
        for (const target of tickTargets) {
          if (isBoxTicked()) break;
          target.click();
          await humanWait(260, 400);
          if (isBoxTicked()) break;
        }
        diag.boxTicked = isBoxTicked();

        // Wait briefly for Vue reactivity to remove `disabled` from the confirm button
        let confirmBtn = null;
        for (let btnTry = 0; btnTry < 8 && !confirmBtn; btnTry++) {
          confirmBtn = findConfirmBtn(true);
          if (!confirmBtn) await sleep(150);
        }

        if (confirmBtn) {
          confirmBtn.click();
          diag.confirmClicked = true;
          await humanWait(650, 900);
        } else {
          // Dismiss stray modal cleanly so it never blocks downstream controls
          const modalRoot = modal.closest(".d-modal, .d-modal-mask") || modal;
          const closeBtn = modalRoot.querySelector('.d-modal-close, [class*="close"], button[aria-label*="关闭"]');
          if (closeBtn) closeBtn.click();
          await sleep(250);
        }
      }
    }
    const finalState = isChecked();
    return {
      ok: finalState === targetState,
      state: finalState,
      ...(finalState !== targetState ? { reason: `「${labelText}」开关未能切换为 ${targetState}`, diag } : {}),
    };
  }

  function findRowDropdownTrigger(row, labelText) {
    if (labelText === "加入合集") return findCollectionTrigger(row);
    const direct = row.querySelector(
      '[class*="select"], [class*="dropdown"], [class*="popover"], [class*="trigger"], button, input'
    );
    if (direct && isVisible(direct)) return direct;
    // Prefer the right-side chevron icon (skip left decorative icon svg)
    const rowRect = row.getBoundingClientRect();
    const rightSvg = Array.from(row.querySelectorAll("svg")).find((s) => {
      const r = s.getBoundingClientRect();
      return isVisible(s) && r.left > rowRect.left + rowRect.width * 0.5;
    });
    return rightSvg?.parentElement || rightSvg || row;
  }

  async function selectDropdownInRow(labelText, targetOptionText) {
    if (!targetOptionText) return { skipped: true };
    const row = findRowContainerByLabel(labelText);
    if (!row) return { ok: false, reason: `未找到「${labelText}」下拉项` };

    row.scrollIntoView({ behavior: "instant", block: "center" });
    await sleep(180);

    const trigger = findRowDropdownTrigger(row, labelText);
    trigger.click();
    await humanWait(600, 900);

    // Support exact match first, then smart keyword aliases matching Xiaohongshu's real options
    const aliases = [targetOptionText];
    if (/ai/i.test(targetOptionText)) {
      aliases.push("笔记含AI合成内容", "AI合成", "AI生成", "AI 合成", "AI 创作", "AI创作", "人工智能");
    } else if (/虚构/.test(targetOptionText)) {
      aliases.push("虚构演绎，仅供娱乐", "虚构演绎", "虚构", "剧情演绎");
    } else if (/广告|营销/.test(targetOptionText)) {
      aliases.push("内容包含营销广告", "营销广告", "广告");
    } else if (/来源|取材|网络/.test(targetOptionText)) {
      aliases.push("内容来源声明", "来源网络", "网络", "转载");
    } else if (/自主拍摄/.test(targetOptionText)) {
      aliases.push("实拍", "自主");
    }

    const isValidOptionEl = (el) => {
      if (!isVisible(el) || row.contains(el) || isInsideEditor(el)) return false;
      const t = (el.textContent || "").trim();
      if (!t || t.length > 32) return false;
      if (el.children.length > 2) return false;
      return true;
    };

    const findInFloating = () => {
      const portalEl = document.getElementById("d-portal");
      const floatingRoots = [
        ...(portalEl ? [portalEl] : []),
        ...Array.from(
          document.querySelectorAll(
            '[class*="popover"], [class*="dropdown"], [class*="menu"], [role="listbox"], [role="dialog"], [class*="modal"], [class*="drawer"], [class*="popup"]'
          )
        ),
      ].filter((r) => r && !row.contains(r) && !isInsideEditor(r));

      for (const cand of aliases) {
        for (const root of floatingRoots) {
          const hit = findElementsByExactOrPartialText(cand, root, "li, div, span, p, label").find(isValidOptionEl);
          if (hit) return hit;
        }
      }
      return null;
    };

    let opt = findInFloating();
    if (!opt && trigger !== row) {
      // Fallback: click the row container itself in case trigger chevron didn't open the Delight UI popover
      row.click();
      await humanWait(550, 800);
      opt = findInFloating();
    }

    // Pass 2: fallback to non-editor short leaf nodes outside the trigger row (for portal popovers with custom classes)
    if (!opt) {
      for (const cand of aliases) {
        opt = findElementsByExactOrPartialText(cand, document, "li, div, span, label, p").find(
          (el) => isValidOptionEl(el) && el.children.length === 0
        );
        if (opt) break;
      }
    }

    if (!opt) {
      // Capture visible popover/floating menu options (including #d-portal) for exact diagnostics before dismissing
      const portalEl = document.getElementById("d-portal");
      const diagNodes = [
        ...(portalEl ? Array.from(portalEl.querySelectorAll("div, li, span, p")) : []),
        ...Array.from(
          document.querySelectorAll(
            '[class*="popover"] div, [class*="popover"] li, [class*="popover"] span, [class*="dropdown"] li, [class*="menu"] li, [role="option"], [role="dialog"] div, [role="dialog"] span'
          )
        ),
      ];
      const seenOpts = diagNodes
        .filter((el) => isVisible(el) && !row.contains(el) && !isInsideEditor(el) && el.children.length === 0)
        .map((el) => (el.textContent || "").trim())
        .filter((t) => t.length >= 2 && t.length <= 32)
        .filter((v, i, a) => a.indexOf(v) === i)
        .slice(0, 10);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      document.body.click();
      await sleep(200);
      return {
        ok: false,
        reason: `未在「${labelText}」下拉列表中找到「${targetOptionText}」${seenOpts.length ? `（可见选项：${seenOpts.join(" / ")}）` : ""}`,
      };
    }
    const chosenText = (opt.textContent || targetOptionText).trim();
    opt.click();
    await humanWait(350, 600);
    // If content declaration opens a dialog with a confirm button (e.g. 确定/完成), confirm it cleanly
    const confirmDialog = Array.from(
      document.querySelectorAll('[role="dialog"], .d-modal, [class*="modal"], [class*="dialog"]')
    ).find((m) => isVisible(m) && /声明|确定|完成/.test(m.textContent || ""));
    if (confirmDialog) {
      const okBtn =
        findElementsByExactOrPartialText("确定", confirmDialog, "button").find(isVisible) ||
        findElementsByExactOrPartialText("完成", confirmDialog, "button").find(isVisible);
      if (okBtn) {
        okBtn.click();
        await humanWait(350, 550);
      }
    }
    return { ok: true, selected: chosenText };
  }

  async function setLocation(locationName) {
    if (!locationName) return { skipped: true };
    const row = findRowContainerByLabel("添加地点");
    if (!row) return { ok: false, reason: "未找到「添加地点」控件" };
    const trigger = row.querySelector("input, button, [class*='select']") || row;
    trigger.click();
    await humanWait(350, 600);
    const searchInput =
      document.querySelector('input[placeholder*="地点"], input[placeholder*="搜索"]') ||
      row.querySelector("input");
    if (searchInput && isVisible(searchInput)) {
      setNativeInputValue(searchInput, locationName);
      await sleep(750);
      const item = findElementsByExactOrPartialText(locationName, document, "li, div, span").find(
        (el) => isVisible(el) && !row.contains(el) && !isInsideEditor(el)
      );
      if (item) {
        item.click();
        await humanWait(300, 500);
        return { ok: true, location: locationName };
      }
    }
    return { ok: false, reason: `未能选中地点「${locationName}」` };
  }

  async function setScheduleTime(scheduleTime) {
    if (!scheduleTime) return { skipped: true };
    const swRes = await toggleSwitchInRow("定时发布", true);
    if (!swRes.ok) {
      const radio = findElementsByExactOrPartialText("定时发布", document, "label, span, div").find(isVisible);
      if (!radio) return { ok: false, reason: "未找到「定时发布」选项" };
      radio.click();
    }
    await humanWait(350, 600);
    const input = document.querySelector('input[placeholder*="日期"], input[placeholder*="时间"]');
    if (!input || !isVisible(input)) {
      return { ok: false, reason: "未找到定时发布时间输入框" };
    }
    setNativeInputValue(input, scheduleTime);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await humanWait(300, 500);
    return { ok: true, scheduleTime };
  }

  async function bindActivity(activityName) {
    if (!activityName) return { skipped: true };
    const cards = findElementsByExactOrPartialText(activityName, document, "div, span, p");
    for (const el of cards) {
      if (!isVisible(el)) continue;
      let box = el.parentElement;
      for (let d = 0; d < 4 && box; d++) {
        const btn = findElementsByExactOrPartialText("关联", box, "button, span, div")[0];
        if (btn && isVisible(btn) && box.getBoundingClientRect().height < 140) {
          btn.click();
          await humanWait(350, 600);
          return { ok: true, activity: activityName };
        }
        box = box.parentElement;
      }
    }
    return { ok: false, reason: `未找到可关联活动「${activityName}」` };
  }

  async function finalizeForm() {
    // Respect Xiaohongshu's closed Shadow DOM on <xhs-publish-btn>:
    // NEVER pierce closed Shadow DOM and NEVER auto-click public publish or submit controls.
    // Dismiss any stray dropdown and scroll smoothly to the bottom action bar for 1-click human confirmation.
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await sleep(150);

    const publishBar = document.querySelector("xhs-publish-btn");
    if (publishBar) {
      publishBar.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      for (const scroller of document.querySelectorAll("main, [class*='publish'], [class*='container'], [class*='scroll']")) {
        if (scroller.scrollHeight > scroller.clientHeight + 40) {
          scroller.scrollTop = scroller.scrollHeight;
        }
      }
    }
    await sleep(300);

    return {
      mode: "fill_only",
      savedDraft: false,
      readyForManualAction: true,
      note: "已完整填好全部图片、文案、#话题与内容设置并滚动至底部，请核对一眼后亲手点击「暂存离开」或「发布」。",
    };
  }

  async function inspectAvailableOptions() {
    await ensureSectionExpanded("内容设置");
    await ensureSectionExpanded("更多设置");

    const activities = [];
    const actHeading = findElementsByExactOrPartialText("关联活动", document, "div, span, p")[0];
    if (actHeading && actHeading.parentElement) {
      const container = actHeading.parentElement.parentElement || actHeading.parentElement;
      const texts = Array.from(container.querySelectorAll("div, span, p"))
        .map((e) => (e.textContent || "").trim())
        .filter(
          (t) =>
            t.length >= 4 &&
            t.length <= 28 &&
            !/^(查看详情|去看看|立即参与|展开|收起|了解更多|查看全部|规则说明|已关联|取消关联)$/.test(t) &&
            !/关联活动|更多|关联|\d{2}-\d{2}/.test(t)
        );
      for (const t of new Set(texts)) {
        activities.push(t);
      }
    }

    const collectionRow = findRowContainerByLabel("加入合集");
    const hasCollectionRow = Boolean(collectionRow);
    const hasOriginalRow = Boolean(findRowContainerByLabel("原创声明"));
    const hasDeclarationRow = Boolean(findRowContainerByLabel("添加内容类型声明"));
    const hasAllowCopyRow = Boolean(findRowContainerByLabel("允许正文复制"));

    // If the editor screen is active and 「加入合集」 is rendered, briefly inspect its real dropdown options
    const collections = [];
    if (collectionRow) {
      try {
        const trigger = findCollectionTrigger(collectionRow);
        trigger.click();
        await sleep(650);

        const skipRe = /^(选择合集|暂不加入|不加入合集|创建合集|新建合集|暂无合集|取消|确定|加入合集)$/;
        const foundNames = new Set();

        // Strategy A: anchor on the 「创建合集」 button inside the opened popover and read sibling entries
        const createBtn = findElementsByExactOrPartialText("创建合集", document, "button, div, span").find(
          (el) => isVisible(el) && !collectionRow.contains(el)
        );
        if (createBtn) {
          let pop = createBtn.parentElement;
          for (let d = 0; d < 4 && pop && pop !== document.body; d++) {
            const r = pop.getBoundingClientRect();
            if (r.height > 45 && r.height < 520 && r.width > 120 && r.width < 520) {
              const leaves = Array.from(pop.querySelectorAll("div, span, li, p"))
                .filter((el) => isVisible(el) && el.children.length === 0)
                .map((el) => (el.textContent || "").trim())
                .filter((t) => t.length >= 1 && t.length <= 40 && !skipRe.test(t));
              for (const t of leaves) foundNames.add(t);
              if (foundNames.size) break;
            }
            pop = pop.parentElement;
          }
        }

        // Strategy B: generic popover / dropdown option selectors
        if (!foundNames.size) {
          const popItems = Array.from(
            document.querySelectorAll(
              '[class*="popover"] li, [class*="popover"] [class*="item"], [class*="dropdown"] li, [class*="select"] [class*="option"], [role="option"], [class*="collection"] [class*="item"]'
            )
          )
            .filter((el) => isVisible(el) && !collectionRow.contains(el))
            .map((el) => (el.textContent || "").trim())
            .filter((t) => t.length >= 1 && t.length <= 40 && !skipRe.test(t));
          for (const t of popItems) foundNames.add(t);
        }

        for (const t of foundNames) collections.push({ id: "", title: t });
        // Close popover cleanly
        document.body.click();
        await sleep(200);
      } catch {
        // ignore dropdown read error
      }
    }

    return {
      collections: collections.slice(0, 20),
      activities: activities.slice(0, 10),
      detectedControls: {
        collection: hasCollectionRow,
        original: hasOriginalRow,
        contentDeclaration: hasDeclarationRow,
        allowCopy: hasAllowCopyRow,
      },
      note: "部分选项（如合集下拉项）仅在上传图片进入编辑页后动态加载。",
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === "xhs:list_options") {
          const result = await inspectAvailableOptions();
          sendResponse({ ok: true, result });
          return;
        }

        if (msg.type === "xhs:fill_form") {
          const p = msg.payload || {};
          const warnings = [];
          const filled = {};

          const uploadRes = await uploadImages(p.images || []);
          filled.imagesUploaded = uploadRes.uploaded;

          filled.titleFilled = await fillTitle(p.title);
          const bodyRes = await fillBodyAndTags(p.content, p.tags);
          Object.assign(filled, bodyRes);

          await ensureSectionExpanded("内容设置");
          await ensureSectionExpanded("更多设置");

          if (p.collection) {
            const r = await selectDropdownInRow("加入合集", p.collection);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.collection = r;
          }
          if (typeof p.original === "boolean") {
            const r = await toggleSwitchInRow("原创声明", p.original);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.original = r;
          }
          if (p.content_declaration) {
            const r = await selectDropdownInRow("添加内容类型声明", p.content_declaration);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.contentDeclaration = r;
          }
          if (p.location) {
            const r = await setLocation(p.location);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.location = r;
          }
          if (p.activity) {
            const r = await bindActivity(p.activity);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.activity = r;
          }
          if (typeof p.allow_copy === "boolean") {
            const r = await toggleSwitchInRow("允许正文复制", p.allow_copy);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.allowCopy = r;
          }
          if (p.schedule_time) {
            const r = await setScheduleTime(p.schedule_time);
            if (!r.ok && !r.skipped) warnings.push(r.reason);
            filled.scheduleTime = r;
          }

          const finalRes = await finalizeForm();
          if (finalRes.warning) warnings.push(finalRes.warning);

          sendResponse({
            ok: true,
            result: {
              ...finalRes,
              filled,
              warnings,
            },
          });
          return;
        }

        sendResponse({ ok: false, error: `Unknown message: ${msg.type}` });
      } catch (err) {
        sendResponse({
          ok: false,
          code: err?.code || "XHS_DOM_ERROR",
          error: String(err?.message || err),
        });
      }
    })();
    return true;
  });
})();
