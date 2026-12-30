# Image editor for Discourse

Your members mark up a screenshot inside the composer: arrows, boxes, text and numbered steps, crop, rotate and flip, and covers for what nobody should see. The edited picture takes the place of the old one in the post.

Works in the Markdown editor and in the rich text editor, on computers and phones.

![On a phone: the pencil in the row of buttons on a selected picture, and the editor it opens](docs/phone.jpg)

## Install

1. In your admin, open **Appearance**, then **Themes and components**, then **Install** and **From a git repository**.
2. Paste `https://github.com/founden-bot/discourse-image-editor`
3. Add the component to the themes your forum uses.

For Discourse 2026.7 and later. It is tested every week on the latest Discourse and on the stable release, with the tests in this repository.

## Use

- **Markdown editor:** each picture in the preview has **Edit image** under it.
- **Rich text editor:** click a picture, then the pencil in the row of buttons on it.

Press **Done** and the new picture is uploaded and put in the post. Its size in the post is updated, its description and scale stay.

PNG, JPEG, WebP, AVIF and HEIC can be edited. Animated GIFs and SVGs have no button.

## What is covered stays covered

A blur or a mosaic is usually worked out from the text under it, so [a small program can read the text back](https://snapapp.im/blog/read-back-a-pixelated-card-number?utm_source=discourse). Here a covered area is painted new and holds nothing of what was there. The edited picture is a new upload, without the place and the phone a photo can carry.

The picture from before the edit stays on your server as an upload that no post uses. Discourse deletes those by itself after the time in the setting `clean orphan uploads grace period hours`, as long as `clean up uploads` is on.

## Private by design

The editor is a file of your own forum. Pictures go from your server to the browser and back, and to nobody else. It needs no outside service, no key and no change to your Content Security Policy.

If your uploads are kept on S3 or another server, that server has to allow your forum to read them (CORS). When it does not, the editor says so and the post stays as it was.

## Settings

| Setting | |
| --- | --- |
| `tools` | Which tools the editor offers. Leave only `redact` and `crop`, for example, and it is a tool for private details |
| `license_key` | Removes the SnapApp mark from the editor |

## License

Free for any forum, with a small SnapApp mark in the corner of the editor, never on the picture. A license key removes the mark: [$199 once](https://snapapp.im/annotate?utm_source=discourse#license) for one forum, any number of members. The code of this component is MIT, the editor has [its own license](LICENSE-EDITOR.md).

The editor is [SnapApp Annotate](https://github.com/founden-bot/snapapp-annotate). We make both. Something not working? [Open an issue](https://github.com/founden-bot/discourse-image-editor/issues).
## Partner & Creator Program (30% Commission, 60-Day Cookie)

Recommend SnapApp in a blog post, YouTube walkthrough, newsletter, or team guide and earn **30% on every website purchase** (60-day cookie, instant self-serve link, $25 minimum payout) across SnapApp Pro, Mac Team Packs (up to $89.70 per 25-Mac pack), Store Pictures, and SnapApp Annotate SDK (up to $447 per Enterprise license).

- Join in 30 seconds: https://snapapp.im/creators
- Jan 1 to Jan 15, 2027 New Year Offer: **35% off SnapApp Pro Lifetime ($12.99, code `SNAPAPP2027`)** at https://snapapp.im/pricing and **35% off Mac Team Packs (code `SNAPAPP2027TEAM`)** at https://snapapp.im/teams
