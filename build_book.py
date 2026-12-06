import os
import re
import zipfile
import xml.etree.ElementTree as ET

BOOK_DIR = r"E:\ShadowofGiran\02_Book"
OUTPUT_DOCX = r"E:\ShadowofGiran\04_Website\books\tin-giranu.docx"

W_NS = "http://schemas." + "openxmlformats.org/wordprocessingml/2006/main"

def get_chapter_num(filename):
    m = re.search(r"Глава[_\s]*(\d+)", filename, re.IGNORECASE)
    return int(m.group(1)) if m else 999

def extract_paragraphs(docx_path):
    paragraphs = []
    if not zipfile.is_zipfile(docx_path):
        print(f"Пропущено (не docx): {os.path.basename(docx_path)}")
        return paragraphs
    with zipfile.ZipFile(docx_path, "r") as z:
        if "word/document.xml" not in z.namelist():
            return paragraphs
        xml_content = z.read("word/document.xml")
    if not xml_content.strip():
        print(f"УВАГА! Порожній всередині: {os.path.basename(docx_path)}")
        return paragraphs
    root = ET.fromstring(xml_content)
    for elem in root.iter():
        if elem.tag.endswith("}p"):
            texts = [sub.text for sub in elem.iter() if sub.tag.endswith("}t") and sub.text]
            full_text = "".join(texts).strip()
            if full_text:
                paragraphs.append(full_text)
    return paragraphs

def escape_xml(text):
    return (text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace('"', "&quot;"))

def build_docx(all_paragraphs, output_path):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    body_xml = []
    for p_text in all_paragraphs:
        safe_text = escape_xml(p_text)
        if re.match(r"^(Глава|Розділ|Пролог|Епілог)\b", p_text, re.IGNORECASE):
            body_xml.append(
                f'<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'
                f'<w:r><w:t>{safe_text}</w:t></w:r></w:p>'
            )
        else:
            body_xml.append(
                f'<w:p><w:r><w:t xml:space="preserve">{safe_text}</w:t></w:r></w:p>'
            )

    document_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W_NS}">
  <w:body>
    {"".join(body_xml)}
  </w:body>
</w:document>'''

    ct_ns = "http://schemas." + "openxmlformats.org/package/2006/content-types"
    rel_ns = "http://schemas." + "openxmlformats.org/package/2006/relationships"
    rel_type = "http://schemas." + "openxmlformats.org/officeDocument/2006/relationships/officeDocument"

    content_types = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="{ct_ns}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>'''

    rels = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="{rel_ns}">
  <Relationship Id="rId1" Type="{rel_type}" Target="word/document.xml"/>
</Relationships>'''

    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/document.xml", document_xml)

def main():
    files = [f for f in os.listdir(BOOK_DIR) if f.endswith(".docx") and not f.startswith("~$")]
    files.sort(key=get_chapter_num)

    all_paragraphs = []
    added_count = 0
    for fname in files:
        path = os.path.join(BOOK_DIR, fname)
        paras = extract_paragraphs(path)
        if not paras:
            continue
        if not re.match(r"^(Глава|Розділ|Пролог|Епілог)\b", paras[0], re.IGNORECASE):
            clean_title = os.path.splitext(fname)[0].replace("_", " ")
            all_paragraphs.append(clean_title)
        all_paragraphs.extend(paras)
        added_count += 1
        print(f"Додано: {fname} ({len(paras)} абзаців)")

    build_docx(all_paragraphs, OUTPUT_DOCX)
    print(f"\nГотово! Зібрано {added_count} глав у {OUTPUT_DOCX}")

if __name__ == "__main__":
    main()
