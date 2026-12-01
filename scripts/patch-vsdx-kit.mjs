import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../node_modules/vsdx-kit/', import.meta.url);
const packageJson = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));

if (packageJson.version !== '0.1.1') {
  throw new Error(`Visaw's compatibility patch expects vsdx-kit 0.1.1, found ${packageJson.version}.`);
}

async function patchFile(relativePath, replacements) {
  const filePath = fileURLToPath(new URL(relativePath, root));
  let source = (await readFile(filePath, 'utf8')).replaceAll('\r\n', '\n');

  for (const { before, after, count = 1 } of replacements) {
    const alreadyPatched = source.split(after).length - 1;

    if (alreadyPatched === count) {
      continue;
    }

    if (alreadyPatched !== 0) {
      throw new Error(`Cannot safely patch ${relativePath}: found a partial prior patch.`);
    }

    const found = source.split(before).length - 1;

    if (found !== count) {
      throw new Error(`Cannot safely patch ${relativePath}: expected ${count} matching section(s), found ${found}.`);
    }

    source = count === 1 ? source.replace(before, after) : source.replaceAll(before, after);

    if (source.split(after).length - 1 !== count) {
      throw new Error(`Cannot safely patch ${relativePath}: replacement count did not match.`);
    }
  }

  await writeFile(filePath, source, 'utf8');
}

await patchFile('dist/drawio/read.js', [
  {
    before: '    if (st.fontSize)\n        style.fontSize = Number(st.fontSize);',
    after: '    if (st.fontSize)\n        style.fontSize = Number(st.fontSize);\n    if (st.fontFamily)\n        style.fontFamily = st.fontFamily;',
  },
  {
    before: 'function mapShapeKind(st) {',
    after: 'function styleForLabel(style, label) {\n    return /[\\u0600-\\u06ff\\u0750-\\u077f\\ufb50-\\ufdff\\ufe70-\\ufeff]/u.test(label)\n        ? { ...style, langId: "fa-IR" }\n        : style;\n}\nfunction mapShapeKind(st) {',
  },
  {
    before: '            style: styleFromMx(st),',
    after: '            style: styleForLabel(styleFromMx(st), htmlToPlainText(String(c.value ?? ""))),',
  },
  {
    before: '            style: edgeArrowStyle(st),',
    after: '            style: styleForLabel(edgeArrowStyle(st), htmlToPlainText(String(c.value ?? "")) || edgeLabels.get(c.id) || ""),',
  },
]);

await patchFile('dist/vsdx/text.js', [
  {
    before: '    const color = style?.fontColor ?? "#111111";',
    after: '    const color = style?.fontColor ?? "#111111";\n    const font = escapeXml(style?.fontFamily ?? DEFAULT_FONT);\n    const lang = style?.langId ? `<Cell N="LangID" V="${escapeXml(style.langId)}"/>` : "";',
  },
  {
    before: '<Cell N="Font" V="${DEFAULT_FONT}"/><Cell N="AsianFont" V="${DEFAULT_FONT}"/>',
    after: '<Cell N="Font" V="${font}"/><Cell N="AsianFont" V="${font}"/>${lang}',
    count: 2,
  },
]);
