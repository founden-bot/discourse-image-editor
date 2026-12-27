import {
  cacheShortUploadUrl,
  lookupCachedUploadUrl,
} from "pretty-text/upload-short-url";
import { ajax } from "discourse/lib/ajax";
import { apiInitializer } from "discourse/lib/api";
import getURL from "discourse/lib/get-url";
import { iconElement } from "discourse/lib/icon-library";
import loadScript from "discourse/lib/load-script";
import { IMAGE_MARKDOWN_REGEX } from "discourse/lib/uploads";
import { i18n } from "discourse-i18n";

const EDITABLE = /^upload:\/\/[^\s]+\.(png|jpe?g|webp|avif|heic|heif)$/i;
const BUTTON = "snapapp-edit-image";
const IMAGE_TOOLBAR =
  '[data-identifier="composer-image-toolbar"] .fk-d-menu__inner-content';

export default apiInitializer((api) => {
  const appEvents = api.container.lookup("service:app-events");
  const dialog = api.container.lookup("service:dialog");
  const composer = api.container.lookup("service:composer");
  let busy = false;

  const isEditable = (shortUrl) => EDITABLE.test(shortUrl || "");

  async function read(address, options) {
    const response = await fetch(address, options);
    const picture = response.ok && (await response.blob());
    if (!picture?.type?.startsWith("image/")) {
      throw new Error(`No picture at ${address}`);
    }
    return picture;
  }

  // This site's own address for the upload comes first: no other server is asked, unless uploads are kept on one.
  async function original(shortUrl) {
    try {
      const path = shortUrl.replace("upload://", "/uploads/short-url/");
      return await read(getURL(path));
    } catch (error) {
      const address = lookupCachedUploadUrl(shortUrl).url;
      if (!address) {
        throw error;
      }
      return read(address, { cache: "reload" });
    }
  }

  async function upload(blob, name) {
    const extension = blob.type.split("/")[1].replace("jpeg", "jpg");
    const data = new FormData();
    data.append("upload_type", "composer");
    if (composer.model?.privateMessage) {
      data.append("for_private_message", "true");
    }
    data.append("file", blob, `${name || "image"}.${extension}`);

    const result = await ajax("/uploads.json", {
      type: "POST",
      data,
      processData: false,
      contentType: false,
    });
    if (!result?.short_url) {
      throw new Error(result?.errors?.[0] || "The upload failed");
    }
    cacheShortUploadUrl(result.short_url, result);
    return result;
  }

  function isDark() {
    const type = getComputedStyle(document.documentElement)
      .getPropertyValue("--scheme-type")
      .trim();
    return type === "dark";
  }

  // Opens the editor on an upload. `replace` puts the new upload in the post, in place of the old one.
  async function edit(shortUrl, name, replace) {
    if (busy) {
      return;
    }
    busy = true;

    try {
      await loadScript(settings.theme_uploads_local["snapapp-annotate"]);

      let picture;
      try {
        picture = await original(shortUrl);
      } catch {
        dialog.alert(i18n(themePrefix("cannot_open")));
        return;
      }

      const kept = ["image/jpeg", "image/webp"].includes(picture.type);
      let uploaded;
      await window.SnapAppAnnotate.annotate(picture, {
        licenseKey: settings.license_key || undefined,
        tools: settings.tools.split("|").filter(Boolean),
        theme: isDark() ? "dark" : "light",
        output: { type: kept ? picture.type : "image/png", quality: 0.92 },
        // The editor waits for this and stays open with everything in it when the upload fails.
        onSave: async ({ blob }) => (uploaded = await upload(blob, name)),
      });

      // Only now: the browser refuses changes to the page behind the editor for as long as it is open.
      if (uploaded) {
        replace(uploaded);
      }
    } finally {
      busy = false;
    }
  }

  // The Markdown editor: a button in the row under each image of the preview.
  function editInMarkdown(index) {
    const text = composer.model?.reply || "";
    const match = [...text.matchAll(IMAGE_MARKDOWN_REGEX)][index];
    const [address] = match?.[5]?.split(/\s/, 1) ?? [];
    if (!isEditable(address)) {
      return;
    }

    const [whole, alt, , scale, extras, target] = match;
    edit(address, alt, (result) => {
      const size = `${result.thumbnail_width}x${result.thumbnail_height}`;
      const rest = target.replace(address, () => result.short_url);
      appEvents.trigger(
        "composer:replace-text",
        whole,
        `![${alt}|${size}${scale || ""}${extras || ""}](${rest})`,
        { regex: IMAGE_MARKDOWN_REGEX, index }
      );
    });
  }

  api.addComposerImageWrapperButton(
    i18n(themePrefix("edit_image")),
    BUTTON,
    "pencil",
    (event) => {
      const button = event.target.closest?.(`.${BUTTON}`);
      if (button) {
        event.preventDefault();
        const row = button.closest(".button-wrapper");
        editInMarkdown(Number(row.dataset.imageIndex));
      }
    },
    isEditable
  );

  // The rich text editor: a button in the toolbar Discourse shows on the selected image.
  function editInRichEditor(view, position) {
    const { originalSrc, alt } = view.state.doc.nodeAt(position).attrs;

    edit(originalSrc, alt, (result) => {
      const { doc, tr } = view.state;
      const node = doc.nodeAt(position);
      if (node?.attrs.originalSrc !== originalSrc) {
        return;
      }
      view.dispatch(
        tr.setNodeMarkup(position, null, {
          ...node.attrs,
          src: result.url,
          originalSrc: result.short_url,
          width: result.thumbnail_width,
          height: result.thumbnail_height,
        })
      );
    });
  }

  function richEditorButton() {
    const label = i18n(themePrefix("edit_image"));
    const button = document.createElement("button");
    button.type = "button";
    button.className = `btn btn-icon no-text toolbar__button ${BUTTON}`;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(iconElement("pencil"));
    return button;
  }

  api.registerRichEditorExtension({
    plugins({ pmState: { Plugin, NodeSelection } }) {
      return new Plugin({
        view() {
          const button = richEditorButton();
          let current;

          // Discourse draws its toolbar a moment after the image is selected.
          const drawn = new MutationObserver(place);
          function place() {
            const toolbar = current?.node.querySelector(IMAGE_TOOLBAR);
            if (toolbar && button.parentNode !== toolbar) {
              toolbar.append(button);
            }
          }

          // Keeps the image selected while the button is pressed.
          button.addEventListener("mousedown", (event) => {
            event.preventDefault();
            event.stopPropagation();
          });
          button.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            editInRichEditor(current.view, current.position);
          });

          return {
            update(view) {
              const { selection } = view.state;
              const node = selection instanceof NodeSelection && selection.node;
              const fits =
                node?.type?.name === "image" &&
                !node.attrs.placeholder &&
                view.editable &&
                isEditable(node.attrs.originalSrc);

              drawn.disconnect();
              if (!fits) {
                current = undefined;
                button.remove();
                return;
              }
              const position = selection.from;
              current = { view, position, node: view.nodeDOM(position) };
              place();
              drawn.observe(current.node, { childList: true, subtree: true });
            },
            destroy() {
              drawn.disconnect();
              button.remove();
            },
          };
        },
      });
    },
  });
});
