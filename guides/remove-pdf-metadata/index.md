# How to remove hidden metadata from a PDF

Source: https://pdf-editor.one/guides/remove-pdf-metadata/
Updated: 2026-12-16

> Open the PDF in Offline PDF Editor and choose Tools → Document properties. You see the hidden details stored in the file, such as the author, title, subject and the software it was made with. Click Remove all properties, then Save.

Every PDF carries a small label you don't see on the page. It can include the author's full name, the document's working title, keywords, the program that created it, and when it was created and changed. When you share the file, the label goes with it.

Usually that's harmless. Sometimes it isn't: a "final" contract whose title still says "Draft 7 with client B's terms", a CV that shows a previous employer's software, or an anonymous report with the author's name in it.

Offline PDF Editor shows you that hidden information and removes it, inside Chrome on your own computer.

Install Offline PDF Editor (free) from the Chrome Web Store: https://chromewebstore.google.com/detail/offline-pdf-editor/ifoemnoigkcnnlfmkcfkckmjgaokehho

## Step 1: Open the PDF

Click the Offline PDF Editor icon in Chrome and open the PDF, or drag it onto the page.

## Step 2: Look at the document properties

Click **Tools** in the toolbar, then **Document properties**. The window lists everything stored in the file:

![Document properties showing the title, author, subject, keywords, software and dates of a contract](https://pdf-editor.one/guides/img/metadata.webp)

| Property | What it can reveal |
|---|---|
| **Title** | Working titles, earlier versions, client names |
| **Author** | Your name, or a colleague's |
| **Subject** and **Keywords** | Internal notes and labels |
| **Created with** and **Produced by** | Software, sometimes the version or company |
| **Created** and **Modified** | When the document was really made or changed |

## Step 3: Remove them

Click **Remove all properties**. This also clears the hidden XMP metadata block that some programs add, even when the visible properties are empty.

## Step 4: Save

Click **Save** and share the new copy. Open **Document properties** on the saved file to check: it should say no properties are stored.

## Other places a PDF can leak information

Metadata is one source. Before sharing a sensitive file, also think about:

- **Text that is covered but not removed.** Black boxes drawn on top don't delete the text under them. Use [real redaction](https://pdf-editor.one/guides/redact-pdf/), which also clears the document properties.
- **Leftover objects.** Edited files can keep old, unused content. **Tools → Clean up** removes unused objects and font data.
- **Comments and highlights.** Check them before you send the file.

## Remove metadata from many files

On the **Tools** page, the **Compress** tool has a checkbox **Also remove metadata (title, author, XMP)**, so you can shrink and clean a file in one step.

## Frequently asked questions

### What is PDF metadata?

Information stored inside the file about the document: title, author, subject, keywords, the creating software and the creation and modification dates.

### How do I see the metadata of a PDF?

Open it in Offline PDF Editor and choose **Tools → Document properties**.

### Does removing metadata change how the PDF looks?

No. Only the hidden properties are removed. The pages stay exactly the same.

### Is the PDF uploaded?

No. The properties are read and removed by your browser on your computer.

### Is removing metadata enough to anonymise a document?

Not always. Names can also appear in the text, headers, footers, comments and images. Check those and [redact](https://pdf-editor.one/guides/redact-pdf/) what needs to go.
