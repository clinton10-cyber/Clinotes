# Clinotes

Notes you can record, tidy with AI, and export. Made by Clinton Tech.

An Android app (WebView shell, Kotlin) for turning rough recordings into notes.

## What it does

- **Record or type.** The microphone in a note records a voice clip with no network. Clips are saved on the phone and can be played back.
- **Voice to text when online.** Each clip is converted to text with your API key (Gemini, OpenAI, Groq, OpenRouter or a custom Whisper-style server) and added to the note. If the connection drops it carries on later. With no usable key it falls back to Google's recogniser on Android 13 or newer.
- **Languages.** Nigerian English and Nigerian Pidgin only, or a mix. Voice clips are typed as spoken (Pidgin stays Pidgin), and Make sense keeps each part in its own language.
- **Make sense (AI).** Pick a mode and tap *Make sense*:
  - **Note** tidies a rough recording into clear notes.
  - **Speaker** keeps only what the speakers said and drops crowd and background talk.
  - **Points** pulls out the topic, key points and any assignments.
  Every result ends with a summary, and *Undo* restores the original text.
- **Export.**
  - Handwritten PNG: the note written by hand on A4 notebook paper (ruled lines, red margin), one image per page, saved to `Pictures/Clinotes`.
  - Handwritten PDF: the same pages in one PDF, saved to `Download/Clinotes`.
  - Typed PDF: clean printed text with selectable words, saved to `Download/Clinotes`.
- **Settings.** Add API keys for each provider, with a link to the page where each key is created. Test a key, choose which one Make sense uses, and set the microphone range.
- **Instructions** are built into the app.

## API keys

| Provider | Get a key |
| --- | --- |
| Google Gemini | https://aistudio.google.com/apikey |
| OpenAI | https://platform.openai.com/api-keys |
| Groq | https://console.groq.com/keys |
| OpenRouter | https://openrouter.ai/keys |
| Anthropic | https://console.anthropic.com/settings/keys |

Keys are stored on the phone by the Android side and are never shown to the web page in full. Anthropic keys can tidy notes but cannot read audio.

## Build

GitHub Actions builds a signed-with-debug-key APK on every push to `main` and publishes it as a release. Add `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD` as repository secrets to sign with your own key so updates install over older builds.

Local build: `gradle assembleRelease` (JDK 17, Android SDK 34).

## Credits

- Handwriting font: Caveat (SIL Open Font License), in `app/src/main/assets/fonts`.
- Typed PDF font: DejaVu Sans (free licence), same folder.
- PDF creation: pdf-lib and @pdf-lib/fontkit (MIT), in `app/src/main/assets/js/vendor`.
