# Reddit Post — r/resumes (Raw ATS Reading-Order & Real .docx Parity)

**Suggested Title:** How to check whether your resume PDF actually parses in reading order (and why two-column exports scramble text)

> **Founder disclosure:** I built Farnavi, a resume builder and ATS checker. I'm sharing the technical root causes we ran into while testing real PDF/`.docx` exports, plus a free zero-login tool you can use to inspect your own file. Nothing in the checklist is blurred or gated behind a signup.

---

A lot of advice about "beating the ATS" treats parsers like a black box. In practice, when a resume parses poorly, it is usually one of two mundane PDF issues you can inspect in 30 seconds:

1. **Image-only (scanned or flattened) PDFs:** Some design tools export text as outlines or rasterized layers. It looks crisp to a human, but the embedded text stream is empty.
2. **Reading-order fragmentation in multi-column layouts:** A visual sidebar can store its text boxes in draw order instead of reading order. When an ATS extracts plain text linearly, a skill from the left column gets stitched straight into the middle of an experience bullet on the right.

### How to test your own resume right now

1. **Quick local check:** Open your PDF, press `Ctrl+A` then `Ctrl+C`, and paste into a plain text editor (Notepad/TextEdit). If dates, headings, and bullets interleave weirdly, an ATS text extractor sees the same thing.
2. **Side-by-side X-Ray (no login required):** You can open https://farnavi.com/ats-xray — it even has a 1-click sample if you don't want to upload your own file. It prints the raw reading-order plain text next to a 26-criteria deterministic checklist (layout structure, section coverage, placeholder leftovers, length, clean URLs, and bullet hygiene) with nothing blurred out.
3. **Check whether your `.docx` is actually editable:** If a builder gives you a "Word export" made of nested floating frames or embedded images, recruiters who copy your contact info or add internal cover notes will fight the file. Single-column `.docx` templates built with real Word styles (like the free Ivy League template at https://farnavi.com/templates/ivy-league-resume-template) keep 1:1 parity across Word, PDF, and TXT in both A4 and US Letter.

### What we changed in our own builder

- **Zero watermarks on free exports:** All 3 free ATS templates export clean, watermark-free vector PDFs ($0, no card required).
- **Single-source proof page:** If you want to verify how the X-Ray, `.docx`/PDF parity, and AI fact-guard behave before ever creating an account, everything is documented with live links at https://farnavi.com/proof.

Happy to answer technical questions about PDF text streams, `.docx` XML structure, or check why a specific layout is splitting weird.
