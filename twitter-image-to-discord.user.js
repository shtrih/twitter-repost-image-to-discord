// ==UserScript==
// @name         twitter-image-to-discord.user.js
// @namespace    https://github.com/shtrih
// @version      2.19
// @description  Repost Image to Discord via Webhook in one click!
// @author       shtrih
// @match        https://twitter.com/*
// @match        https://tweetdeck.twitter.com/*
// @match        https://x.com/*
// @run-at       document-end
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @connect      discordapp.com
// @connect      discord.com
// @homepage     https://github.com/shtrih/twitter-repost-image-to-discord
// @supportURL   https://github.com/shtrih/twitter-repost-image-to-discord/issues
// @downloadURL  https://github.com/shtrih/twitter-repost-image-to-discord/raw/master/twitter-image-to-discord.user.js
// @updateURL    https://github.com/shtrih/twitter-repost-image-to-discord/raw/master/twitter-image-to-discord.user.js
// @icon         https://www.google.com/s2/favicons?sz=64&domain=x.com
// ==/UserScript==

/**
 * @see https://discord.com/developers/docs/resources/webhook#execute-webhook
 */

let config;
const STORAGE_KEY = 'twttr-img2dscrd',
    // Old UI / TweetDeck: media blocks carry data-testid attributes
    CONTAINER_IMG = 'section article div[data-testid="tweetPhoto"] img:not([alt="Embedded video"])',
    CONTAINER_VID = 'section article div[data-testid="tweetPhoto"]:has([data-testid="playButton"]), section article div[data-testid="tweetPhoto"]:has(div[data-testid="videoPlayer"])',
    // New UI (2026 redesign): no data-testid anywhere. Every photo (feed grid, carousel
    // cell, quoted post) lives in a div.relative.overflow-hidden covered by an overlay
    // link /…/photo/N, videos render as a plain <video> inside a similar box.
    // [role="link"] (quoted post card) also carries these classes but wraps the whole
    // card — excluding it prevents avatar/text false positives
    CONTAINER_IMG_NEW = 'section article div.relative.overflow-hidden:not([role="link"]):has(img[src*="pbs.twimg.com/media/"]):not(:has(video))',
    CONTAINER_VID_NEW = 'section article div.relative.overflow-hidden:not([role="link"]):has(video)',
    CONTAINER_TEXT = 'section article',
    TYPE_IMG = 'img',
    TYPE_VID = 'vid',
    IMG_SIZES = {
        small: 'small (680px)',
        medium: 'medium (1200px)',
        large: 'large (2048px)',
        orig: 'orig (original)'
    },
    EMBED_DOMAINS = ['fixvx.com', 'vxtwitter.com', 'fxtwitter.com', 'fixupx.com', 'cunnyx.com'],
    DEFAULT_EMBED_DOMAIN = 'fixvx.com',
    EMBED_LANGS = ['en', 'ru', 'ja', 'ko', 'zh', 'es', 'pt', 'fr', 'de', 'it', 'tr', 'id', 'vi', 'th', 'uk', 'pl']
;

run();

function run () {
    GM_addStyle(`
        #${STORAGE_KEY} {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 500px;
            max-width: calc(100vw - 20px);
            max-height: calc(100vh - 20px);
            display: flex;
            flex-direction: column;
            background: #1e1e1e;
            color: #eee;
            border: 1px solid #555;
            border-radius: 4px;
            box-shadow: 0 5px 20px rgba(0, 0, 0, .6);
            z-index: 10000;
            font-size: 14px;
            line-height: 1.4;
        }
        #${STORAGE_KEY}.hidden {
            display: none;
        }
        #${STORAGE_KEY} .dlg-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 14px;
            background: #2a2a2a;
            border-bottom: 1px solid #444;
            border-radius: 4px 4px 0 0;
            font-weight: bold;
        }
        #${STORAGE_KEY} .dlg-title {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        #${STORAGE_KEY} .dlg-body {
            padding: 10px 14px;
            overflow-y: auto;
        }
        #${STORAGE_KEY} .dlg-footer {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            padding: 10px 14px;
            background: #2a2a2a;
            border-top: 1px solid #444;
            border-radius: 0 0 4px 4px;
        }
        #${STORAGE_KEY} button {
            background: #3a3a3a;
            color: #eee;
            border: 1px solid #555;
            border-radius: 3px;
            padding: 4px 12px;
            cursor: pointer;
            font: inherit;
        }
        #${STORAGE_KEY} button:hover {
            background: #4a4a4a;
        }
        #${STORAGE_KEY} .dlg-close {
            padding: 0 8px;
            font-size: 16px;
            line-height: 24px;
        }
        #${STORAGE_KEY} .add-hook {
            margin-top: 10px;
            font-size: 16px;
            padding: 2px 14px;
        }
        #${STORAGE_KEY} p {
            margin: 4px 0;
        }
        #${STORAGE_KEY} input[type=text], #${STORAGE_KEY} input[type=url], #${STORAGE_KEY} select {
            width: 100%;
            box-sizing: border-box;
            background: #111;
            color: #eee;
            border: 1px solid #555;
            border-radius: 3px;
            padding: 4px 6px;
            font: inherit;
        }
        #${STORAGE_KEY} input:invalid {
            color: red;
        }
        #${STORAGE_KEY} label {
            display: inline-block;
            width: 100%;
        }
        #${STORAGE_KEY} .hooks {
            display: flex;
            align-items: center;
            border: 1px solid #444;
            border-radius: 4px;
            background: #262626;
            padding: 6px 8px;
            margin: 10px 0 0;
        }
        #${STORAGE_KEY} .drag-handle {
            flex: none;
            cursor: grab;
            padding: 0 8px 0 0;
            color: #999;
            font-size: 16px;
            line-height: 1.2;
            user-select: none;
            -webkit-user-select: none;
        }
        #${STORAGE_KEY} .drag-handle:hover {
            color: #eee;
        }
        #${STORAGE_KEY} .hooks.dragging {
            opacity: .5;
        }
        #${STORAGE_KEY} .hook-fields {
            flex: 1;
            min-width: 0;
        }
        .share-42 {
            position: absolute;
            background: rgba(255, 255, 255, 0.92);
            color: #1c2733;
            font-size: 13px;
            line-height: 18px;
            padding: 1px 6px;
            margin: 1px;
            border: 1px solid rgba(0, 0, 0, 0.15);
            border-radius: 9999px;
            /* shadow keeps the pills visible on light photos too */
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
            white-space: nowrap;
            /* must sit above the new UI's media overlay link (z-10) */
            z-index: 20;
            transition: background-color .1s ease, border-color .1s ease;
        }
        /* transparent row wrapper positions one hook's chips; the chips inside
           are separate pills — a pill nested into another renders concentric rings.
           z-index must beat the media overlay link (z-10), otherwise the pointer
           over the invisible icon area hits the overlay and never hovers the row */
        .share-42-group {
            position: absolute;
            z-index: 20;
        }
        .share-42:hover {
            background: rgba(232, 244, 253, 0.95);
            border-color: #1d9bf0;
            cursor: pointer;
        }
        /* single-emoji action chips become circles — narrower than text pills */
        .share-42[data-action] {
            box-sizing: border-box;
            width: 22px;
            height: 22px;
            padding: 0;
            line-height: 20px;
            text-align: center;
            border-radius: 50%;
        }
        /* chips flow inline inside their group; absolutely positioned siblings
           would all take the same static position and cover each other */
        .share-42-group .share-42 {
            position: relative;
            display: inline-block;
        }
        /* action icons stay invisible to keep the feed clean; they pop up when
           the pointer is over the row (the hook pill or the reserved icon area).
           visibility — not display — keeps the space reserved, so the hover zone
           is always the whole row and icons don't vanish under the cursor */
        .share-42-group .share-42[data-action] {
            visibility: hidden;
        }
        .share-42-group:hover .share-42[data-action] {
            visibility: visible;
        }
        /* videos: the whole-tweet chip is redundant, stays hidden on hover too */
        .share-42-tweet-disabled {
            visibility: hidden !important;
        }
        /* dark theme: new UI sets data-theme on <html>, tweetdeck used a class */
        html[data-theme="dark"] .share-42,
        html.dark .share-42 {
            background: rgba(21, 32, 43, 0.92);
            color: #eee;
            border-color: rgba(255, 255, 255, 0.22);
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
        }
        html[data-theme="dark"] .share-42:hover,
        html.dark .share-42:hover {
            background: rgba(32, 58, 82, 0.95);
            border-color: #1d9bf0;
        }
        .js-mediaembed .share-42 {
            display: none;
        }
        /* carousel prev/next navigation must stay above the share pills; the
           translate() on the wrapper creates its own stacking context, so the
           wrapper itself needs the z-index, not the button. Matching any labeled
           button in a vertically centered floating wrapper keeps it locale-proof */
        article div[class*="top-1/2"][class*="-translate-y-1/2"]:has(> button[aria-label]) {
            z-index: 30;
        }
        /* the settings pill reuses the chip styles, but floats above the page;
           this rule must stay after the .share-42 ones to win position/z-index */
        .${STORAGE_KEY}-settings {
            position: fixed;
            bottom: 6px;
            right: 6px;
            z-index: 1000;
            font-size: 15px;
            padding: 2px 8px;
        }
    `);

    const getReposterForm = (reposterNickname, isAuthorInText, imageSize, embedDomain, embedLang) => `<div class="reposter">
            <p><label>Your nickname:
                <input type="text" placeholder="Optional" name="nickname" value="${reposterNickname}" /></label></p>
            <p>
                Image's author placement:
                <label><input type="radio" name="authorInText" value="0" ${isAuthorInText ? '' : 'checked'} />in nickname</label>
                <label><input type="radio" name="authorInText" value="1" ${isAuthorInText ? 'checked' : ''} />in message text</label>
            </p>
            <p><label>Image size:
                <select name="imageSize">${Object.entries(IMG_SIZES).map(([value, label]) =>
                    `<option value="${value}"${imageSize === value ? ' selected' : ''}>${label}</option>`
                ).join('')}</select>
            </label></p>
            <p><label>Embed domain (for video links):
                <input type="text" name="embedDomain" placeholder="${DEFAULT_EMBED_DOMAIN}" list="${STORAGE_KEY}-embed-domains" value="${embedDomain}" pattern="^(https?:[/]{2})?([a-zA-Z0-9-]+[.])+[a-zA-Z]{2,}[/]?$" />
                <datalist id="${STORAGE_KEY}-embed-domains">${EMBED_DOMAINS.map((domain) =>
                    `<option value="${domain}"></option>`
                ).join('')}</datalist>
            </label></p>
            <p><label>Embed language (optional):
                <input type="text" name="embedLang" placeholder="off" list="${STORAGE_KEY}-embed-langs" value="${embedLang}" pattern="^[a-z]{2}(-[a-zA-Z]{2,4})?$" />
                <datalist id="${STORAGE_KEY}-embed-langs">${EMBED_LANGS.map((lang) =>
                    `<option value="${lang}"></option>`
                ).join('')}</datalist>
            </label></p>
        </div>`,
        getHooksForm = (title, hookUri) => `<div class="hooks">
            <span class="drag-handle" title="Drag to sort">&#x280F;</span>
            <div class="hook-fields">
                <p><label>Title: <input type="text" placeholder="Post to Discord" value="${title}" /></label></p>
                <p><label>Webhook URL: <input type="url" placeholder="https://discord.com/api/webhooks/00000000000000000000/XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" pattern="^https?://discord(app)?[.]com/.+" value="${hookUri}" /></label></p>
            </div>
        </div>`,
        spoilerTitle = '🙈',
        textMessageTitle = '📝',
        tweetLinkTitle = '🔗',
        createShareLink = (title, hookIndex) => {
            const link = document.createElement('div');
            link.className = 'btn-link share-42';
            link.dataset.hookIndex = hookIndex;
            link.textContent = title;
            return link;
        },
        hook = function (title = '', uri = '') {
            return {title, uri}
        },
        convertLegacyConfig = function(config) {
            if (!config.imageSize) {
                config.imageSize = 'medium';
            }
            if (!config.embedDomain) {
                config.embedDomain = DEFAULT_EMBED_DOMAIN;
            }
            return config;
        },
        loadDialogState = function() {
            config = loadConfig();

            if (config) {
                config = convertLegacyConfig(config);
            }
            else {
                config = {
                    reposterNickname: '',
                    authorInText: 0,
                    imageSize: 'medium',
                    embedDomain: DEFAULT_EMBED_DOMAIN,
                    embedLang: '',
                    hooks: [
                        hook()
                    ]
                }
            }

            formsContainer.insertAdjacentHTML('afterbegin',
                getReposterForm(config.reposterNickname || '', config.authorInText || 0, config.imageSize, config.embedDomain || DEFAULT_EMBED_DOMAIN, config.embedLang || '')
            );
            formsContainer.insertAdjacentHTML('beforeend',
                config.hooks.map((item) => getHooksForm(item.title, item.uri)).join('')
            );
        },
        saveDialogState = function (dialogEl) {
            const cfg = {hooks: []};

            cfg.reposterNickname = dialogEl.querySelector('input[name="nickname"]').value;
            cfg.authorInText = Number(
                dialogEl.querySelector('input[name="authorInText"]:checked')?.value || 0
            );
            cfg.imageSize = dialogEl.querySelector('select[name="imageSize"]').value;
            cfg.embedDomain = dialogEl.querySelector('input[name="embedDomain"]').value.trim() || DEFAULT_EMBED_DOMAIN;
            cfg.embedLang = dialogEl.querySelector('input[name="embedLang"]').value.trim();

            dialogEl.querySelectorAll('.hooks').forEach(function (block) {
                const inputs = block.querySelectorAll('input'),
                    title = inputs[0].value,
                    uri = inputs[1].value.trim()
                ;
                if (uri) {
                    cfg.hooks.push(hook(title, uri));
                }
            });

            config = cfg;
            saveConfig(cfg);
            shareButtonsCreate(cfg);
        },
        getTweetLink = (container) => {
            const article = container.closest('article')
            if (!article) {
                return
            }

            // New UI: the photo is covered by an overlay link /user/status/<id>/photo/<n>
            // (a video box has no such link). For a quoted post this is the only link
            // carrying its status id, so it must be checked before the article ones
            const mediaLink = container.querySelector('a[href*="/photo/"]')
            if (mediaLink) {
                return mediaLink.getAttribute('href').replace(/\/photo\/\d+$/, '')
            }

            // Old UI: the timestamp <time> element is linked to the tweet
            const timeLink = article.querySelector('time')?.closest('a')?.getAttribute('href')
            if (timeLink) {
                return timeLink
            }

            // New UI: the timestamp link is /user/status/<id>; quoted-post links live
            // inside a [role="link"] card (or end with /photo/<n>) — skip them
            const statusLink = [...article.querySelectorAll('a[href*="/status/"]')]
                .find(a => /^\/[^/]+\/status\/\d+$/.test(a.getAttribute('href')) && !a.closest('[role="link"]'))
            ;
            return statusLink?.getAttribute('href')
        },
        getImgURI = (imageContainer) => {
            const img = imageContainer.querySelector('img'),
                size = config.imageSize || 'medium'
            ;
            let imageUri = img.getAttribute('src');

            // External link image has no :orig version
            if (!/[/]card_img[/]/.test(imageUri)) {
                // Old UI: the url comes from the background-image style of the sibling div.
                // New UI: the img has the src directly and there is no sibling at all
                const bgStyle = img.previousElementSibling?.getAttribute('style');
                if (bgStyle && bgStyle.includes('background-image')) {
                    imageUri = bgStyle
                        // background-image: url("https://pbs.twimg.com/media/EA0z0mvVUAAY1Ck?format=jpg&name=small"); →
                        // → https://pbs.twimg.com/media/EA0z0mvVUAAY1Ck?format=jpg&name=small
                        .replace('filter: brightness(1); ', '')
                        .replace('background-image: url("', '')
                        .replace(/"[)];$/, '')
                    ;

                    if (size === 'orig') {
                        // → https://pbs.twimg.com/media/EA0z0mvVUAAY1Ck.jpg:orig
                        imageUri = imageUri.replace('?format=', '.').replace(/(&name=[^&]+)?$/, ':orig');
                        return imageUri
                    }
                }
            }

            // ?format=jpg&name=small → ?format=jpg&name=<configured size>
            return imageUri.replace(/([?&]name=)[^&]+/, '$1' + size)
        },
        getUserLogin = (container) => {
            return extractUsernameFromUri(getTweetLink(container))
        },
        fixDomain = (uri) => {
            // The setting may be entered with a scheme or a trailing slash — normalize it
            const domain = (config.embedDomain || DEFAULT_EMBED_DOMAIN)
                .replace(/^https?:[/]{2}/, '')
                .replace(/[/].*$/, '')
            ;
            // Appending a language code makes vxtwitter/fixvx translate the embed
            // text; fxtwitter/fixupx only localize their embed labels with it
            const lang = (config.embedLang || '').trim();
            return 'https://' + domain + uri + (lang ? '/' + lang : '');
        },
        getText = (container) => {
            const
                // Clone so we don't mutate the live DOM
                article = container.closest('article').cloneNode(true),
                xp = new XPathEvaluator()
            ;

            // Replace emoji images with their alt text
            // <img alt="😭" src="https://abs-0.twimg.com/emoji/v2/svg/1f62d.svg">
            article.querySelectorAll('img[alt]').forEach(img => {
                img.replaceWith(document.createTextNode(img.alt));
            });

            // Drop quoted posts so their text doesn't leak into the parent's text
            article.querySelectorAll('article article').forEach(quoted => quoted.remove());

            // The tweet text container carries a lang attribute; a machine-translated
            // post renders the text without lang in a .text-lead.whitespace-pre-wrap
            // div instead (the original text div has these classes too)
            const textDiv = article.querySelector('div[lang], div.text-lead.whitespace-pre-wrap');
            if (textDiv) {
                return textDiv.textContent
            }

            let result = xp.evaluate('div/div/div[2]/div[2]/div[2]', article, null, XPathResult.STRING_TYPE).stringValue
            if (result) {
                return result
            }
            return xp.evaluate('div/div/div[3]/div', article, null, XPathResult.STRING_TYPE).stringValue;
        },
        shareClickHandler = (e) => {
            e.preventDefault();
            e.stopPropagation();

            const
                data = {
                    // content    string   the message contents (up to 2000 characters)	one of content, file, embeds
                    // username   string   override the default username of the webhook	false
                }
                , shareLink = e.target.closest('.share-42')
                , action = shareLink.dataset.action
                , hookUri = config.hooks[ shareLink.dataset.hookIndex ].uri
            ;
            let content = ``,
                byNickname = getUserLogin(btnsContainer)
            ;
            if (action === 'tweet') {
                content = fixDomain(getTweetLink(btnsContainer))
            } else if (containerType === TYPE_IMG) {
                content = getImgURI(btnsContainer)
            } else if (containerType === TYPE_VID) {
                content = fixDomain(getTweetLink(btnsContainer))
            }

            if (action === 'spoiler') {
                content = `|| ${content} ||`;
            } else if (action === 'text') {
                let message = prompt("Enter your message", getText(btnsContainer));
                if (message === null) {
                    return
                }
                else if (message !== "") {
                    content = `${message}\n${content}`;
                }
            }

            if (config.reposterNickname) {
                byNickname = config.reposterNickname + ' 🔁 ' + byNickname;

                if (config.authorInText) {
                    content = 'by `' + byNickname + '`:\n' + content;
                    byNickname = config.reposterNickname;
                }
            }

            data.username = byNickname;
            data.content = content;

            GM_xmlhttpRequest({
                method: 'POST',
                url: hookUri,
                data: JSON.stringify(data),
                overrideMimeType: 'application/json',
                headers: {
                    'Content-Type': 'application/json'
                },
                onload: (res) => {
                    if (res.status >= 400) {
                        alert('Error send request to Discord. See console (F12).');
                        console.log('Error sending Discord request:', res?.responseText, res);
                    }
                }
            });
        },
        shareButtonsCreate = function (cfg) {
            if (shareButtons) {
                shareButtons.remove();
            }

            shareButtons = document.createElement('div');
            for (let i = 0; i < cfg.hooks.length; i++) {
                // A transparent wrapper positions the row; the chips inside are
                // separate pills — a pill nested into another renders concentric rings
                const group = document.createElement('div');
                group.className = 'share-42-group';
                group.setAttribute('style', `top: ${i * 23 + 4}px`);

                const link = createShareLink(cfg.hooks[i].title, i);
                link.addEventListener('click', shareClickHandler);

                const spoilerLink = createShareLink(spoilerTitle, i);
                spoilerLink.title = 'With spoiler';
                spoilerLink.dataset.action = 'spoiler';
                spoilerLink.addEventListener('click', shareClickHandler);

                const textLink = createShareLink(textMessageTitle, i);
                textLink.title = 'With text message';
                textLink.dataset.action = 'text';
                textLink.addEventListener('click', shareClickHandler);

                const tweetLinkBtn = createShareLink(tweetLinkTitle, i);
                tweetLinkBtn.title = 'Whole tweet link (embed)';
                tweetLinkBtn.dataset.action = 'tweet';
                tweetLinkBtn.classList.add('share-42-tweet');
                tweetLinkBtn.addEventListener('click', shareClickHandler);

                group.append(link, spoilerLink, textLink, tweetLinkBtn);
                shareButtons.append(group);
            }
        },
        // The whole-tweet link button duplicates the main hook action on videos,
        // so it is only shown while hovering photo media
        toggleTweetLinks = function (visible) {
            shareButtons.querySelectorAll('.share-42-tweet').forEach((el) => {
                el.classList.toggle('share-42-tweet-disabled', !visible);
            });
        }
    ;
    let btnsContainer,
        containerType,
        shareButtons
    ;

    document.body.insertAdjacentHTML('beforeend', `
<div id="${STORAGE_KEY}" class="hidden" role="dialog" aria-label="Settings of twitter-image-to-discord.user.js">
<div class="dlg-header">
    <span class="dlg-title">Settings of twitter-image-to-discord.user.js</span>
    <button type="button" class="dlg-close" title="Close">&times;</button>
</div>
<div class="dlg-body">
    <p>Fill out fields with Discord hooks.</p>
    <p>Where you can find it:
        <a href="https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks" target="_blank">Intro to Webhooks</a>.
    </p>
    <div class="dlg-forms"></div>
    <button type="button" class="add-hook" title="Add more hooks">+</button>
</div>
<div class="dlg-footer">
    <button type="button" class="dlg-save">Save</button>
    <button type="button" class="dlg-cancel">Cancel</button>
</div>
</div>
<a class="share-42 ${STORAGE_KEY}-settings" title="Settings of twitter-image-to-discord.user.js">⚙️</a>`);

    const dialog = document.getElementById(STORAGE_KEY),
        formsContainer = dialog.querySelector('.dlg-forms'),
        dialogAddButton = dialog.querySelector('.add-hook'),
        closeDialog = () => dialog.classList.add('hidden')
    ;

    dialog.querySelector('.dlg-save').addEventListener('click', () => {
        saveDialogState(dialog);
        closeDialog();
    });
    dialog.querySelector('.dlg-cancel').addEventListener('click', closeDialog);
    dialog.querySelector('.dlg-close').addEventListener('click', closeDialog);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !dialog.classList.contains('hidden')) {
            closeDialog();
        }
    });

    dialogAddButton.addEventListener('click', () => {
        formsContainer.insertAdjacentHTML('beforeend', getHooksForm('', ''));
    });

    document.querySelector(`.${STORAGE_KEY}-settings`).addEventListener('click', () => {
        dialog.classList.remove('hidden');
    });

    // Hooks sorting: drag & drop by the handle. draggable is enabled only while
    // the pointer is down on the handle, so text selection in the fields is not affected.
    let draggedHook = null;

    formsContainer.addEventListener('mousedown', (e) => {
        const block = e.target.closest('.hooks');
        if (block && e.target.closest('.drag-handle')) {
            block.draggable = true;
        }
    });

    formsContainer.addEventListener('dragstart', (e) => {
        const block = e.target.closest('.hooks');
        if (!block || !block.draggable) {
            return;
        }
        draggedHook = block;
        // Firefox skips the drag when there is no data
        e.dataTransfer.setData('text/plain', block.querySelector('input').value);
        e.dataTransfer.effectAllowed = 'move';
        block.classList.add('dragging');
    });

    formsContainer.addEventListener('dragover', (e) => {
        if (!draggedHook) {
            return;
        }
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        // Insert before the first block whose middle is below the cursor
        const nextBlock = [...formsContainer.querySelectorAll('.hooks:not(.dragging)')]
            .find((el) => {
                const rect = el.getBoundingClientRect();
                return e.clientY < rect.top + rect.height / 2;
            })
        ;
        formsContainer.insertBefore(draggedHook, nextBlock ?? null);
    });

    formsContainer.addEventListener('drop', (e) => e.preventDefault());
    formsContainer.addEventListener('dragend', () => {
        if (draggedHook) {
            draggedHook.classList.remove('dragging');
            draggedHook.draggable = false;
            draggedHook = null;
        }
    });
    // Plain click on the handle starts no drag — clear the leftover draggable flag
    document.addEventListener('mouseup', () => {
        formsContainer.querySelectorAll('.hooks[draggable="true"]')
            .forEach((el) => el.draggable = false);
    });

    loadDialogState();

    shareButtonsCreate(config);

    // Emulate jQuery's delegated mouseenter/mouseleave: react only when the pointer
    // actually crosses the matched element's boundary.
    const hoverEnter = (selector, handler) => {
        document.addEventListener('mouseover', (e) => {
            const el = e.target.closest(selector);
            if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) {
                handler(el, e);
            }
        });
    };
    const hoverLeave = (selector, handler) => {
        document.addEventListener('mouseout', (e) => {
            const el = e.target.closest(selector);
            if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) {
                handler(el, e);
            }
        });
    };

    // Delegated events on document work no matter when React renders <main>,
    // so no fixed delay is needed and slow page loads don't break the script.
    hoverEnter(CONTAINER_IMG, (el) => {
        containerType = TYPE_IMG;
        btnsContainer = el.closest('a');
        btnsContainer?.prepend(shareButtons);
        toggleTweetLinks(true);
    });
    // New UI: the matched element is the media box itself, there is no <a> wrapper
    hoverEnter(CONTAINER_IMG_NEW, (el) => {
        containerType = TYPE_IMG;
        btnsContainer = el;
        el.prepend(shareButtons);
        toggleTweetLinks(true);
    });
    hoverEnter(CONTAINER_VID, (el) => {
        containerType = TYPE_VID;
        btnsContainer = el;
        el.prepend(shareButtons);
        toggleTweetLinks(false);
    });
    hoverEnter(CONTAINER_VID_NEW, (el) => {
        containerType = TYPE_VID;
        btnsContainer = el;
        el.prepend(shareButtons);
        toggleTweetLinks(false);
    });
    hoverLeave(CONTAINER_TEXT, () => {
        shareButtons.remove();
    });
}

/**
 * @param {string} uri /username/status/1158526558497169408
 *                     /username
 *                     /username/status/1158301826770358273/photo/3
 * @return {string} @username
 */
function extractUsernameFromUri(uri) {
    let result = uri.replace('/', '@'),
        search = result.search(/[/]/)
    ;

    if (search > 0) {
        result = result.substring(0, search);
    }

    return result;
}

function saveConfig(config) {
    return setLocalStorageItem(STORAGE_KEY, JSON.stringify(config));
}

function loadConfig() {
    try {
        return JSON.parse(getLocalStorageItem(STORAGE_KEY))
    } catch (e) {
        console.log('Failed to parse local storage item ' + STORAGE_KEY + ', ' + e + '.');
        return false;
    }
}

function getLocalStorageItem(name) {
    try {
        return localStorage.getItem(name);
    }
    catch (e) {
        return null;
    }
}

function setLocalStorageItem(name, value) {
    try {
        localStorage.setItem(name, value);
    } catch (e) {
        console.log('Failed to set local storage item ' + name + ', ' + e + '.');
        return false;
    }

    return true;
}
