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
    before: '    s = s.replace(/<br\\s*\\/?>/gi, "\\n");',
    after: '    s = s.replace(/<br\\s*\\/?>/gi, "\\n");\n    s = s.replace(/<hr\\b[^>]*\\/?>/gi, "\\n");',
  },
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
  {
    before: '        const mxPoints = asArray(g.mxPoint);\n        for (const pt of mxPoints) {',
    after: '        const mxPoints = asArray(g.mxPoint);\n        const sourceConnected = c.source != null && cellById.has(c.source);\n        const targetConnected = c.target != null && cellById.has(c.target);\n        for (const pt of mxPoints) {',
  },
  {
    before: '            if (pt.as === "sourcePoint") {',
    after: '            if (pt.as === "sourcePoint" && !sourceConnected) {',
  },
  {
    before: '            if (pt.as === "targetPoint") {',
    after: '            if (pt.as === "targetPoint" && !targetConnected) {',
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

const bootstrapPath = fileURLToPath(new URL(
  '../drawio/src/main/webapp/js/bootstrap.js',
  import.meta.url,
));
let bootstrap = (await readFile(bootstrapPath, 'utf8')).replaceAll('\r\n', '\n');
const electronDetection = `var mxIsElectron = (window.process != null && window.process.versions != null &&
                    window.process.versions['electron'] != null) ||
                    (navigator.userAgent != null && navigator.userAgent.toLowerCase().indexOf(' electron/') > -1 &&
                    navigator.userAgent.indexOf(' draw.io/') > -1);`;

if (!bootstrap.includes(electronDetection)) {
  const userAgentDetection = /var mxIsElectron = navigator\.userAgent != null && navigator\.userAgent\.toLowerCase\(\)\.indexOf\(' electron\/'\) > -1 &&\s*navigator\.userAgent\.indexOf\(' draw\.io\/'\) > -1;/g;
  const matches = [...bootstrap.matchAll(userAgentDetection)];

  if (matches.length !== 1) {
    throw new Error(`Cannot safely detect Electron: expected one User-Agent check in bootstrap.js, found ${matches.length}.`);
  }

  bootstrap = bootstrap.replace(userAgentDetection, electronDetection);
}

const earlyCheck = '                mxScriptsLoaded = true;\n                checkAllLoaded();';
const deferredCheck = '                mxScriptsLoaded = true;\n                if (!mxIsElectron)\n                {\n                    checkAllLoaded();\n                }';
const electronLoad = "mxscript('js/diagramly/ElectronApp.js', function()\n                        {\n                            mxscript('js/extensions.min.js', function()";
const electronLoadWithCheck = "mxscript('js/diagramly/ElectronApp.js', function()\n                        {\n                            checkAllLoaded();\n                            mxscript('js/extensions.min.js', function()";
const hasDeferredCheck = bootstrap.includes(deferredCheck);
const hasElectronLoadWithCheck = bootstrap.includes(electronLoadWithCheck);

if (hasDeferredCheck !== hasElectronLoadWithCheck) {
  throw new Error('Cannot safely order Visaw startup: bootstrap.js contains a partial custom patch.');
}

if (!hasDeferredCheck) {
  if (bootstrap.split(earlyCheck).length - 1 !== 1 || bootstrap.split(electronLoad).length - 1 !== 1) {
    throw new Error('Cannot safely order Visaw startup: bootstrap.js no longer matches the expected draw.io Desktop source.');
  }

  bootstrap = bootstrap.replace(earlyCheck, deferredCheck).replace(electronLoad, electronLoadWithCheck);
}

await writeFile(bootstrapPath, bootstrap, 'utf8');

const appBundlePath = fileURLToPath(new URL(
  '../drawio/src/main/webapp/js/app.min.js',
  import.meta.url,
));
let appBundle = (await readFile(appBundlePath, 'utf8')).replaceAll('\r\n', '\n');

const localExportMethod = `EditorUi.prototype.exportVisio=function(currentPage)
{
	if (!this.spinner.spin(document.body, mxResources.get("loading")))
	{
		return;
	}

	var editorUi = this;

	try
	{
		var xml = this.getFileData(true, null, null, null, true,
			currentPage === true, null, null, null, true);

		window.electron.request({
			action: "exportVsdx",
			xml: xml,
			fileTitle: this.getBaseFilename(true),
			lastExportDir: window.localStorage.getItem(".lastExpDir")
		}, function(result)
		{
			if (result != null)
			{
				try
					{
					window.localStorage.setItem(".lastExpDir", result.directory);
				}
				catch (e) {}
			}

			editorUi.spinner.stop();
		}, function(errMsg, e)
		{
			editorUi.spinner.stop();
			editorUi.handleError(e || errMsg);
		});
	}
	catch (e)
	{
		this.spinner.stop();
		this.handleError(e);
	}
}`;

if (!appBundle.includes(localExportMethod)) {
  const exportMethod = 'EditorUi.prototype.exportVisio=function(d){';
  const nextMethod = ';EditorUi.prototype.convertLucidChart=function(d,f,l){';
  const start = appBundle.indexOf(exportMethod);
  const end = appBundle.indexOf(nextMethod, start);

  if (start < 0 || appBundle.indexOf(exportMethod, start + exportMethod.length) >= 0 || end < 0) {
    throw new Error('Cannot safely replace the VSDX exporter: app.min.js no longer matches the expected draw.io Desktop bundle.');
  }

  appBundle = appBundle.slice(0, start) + localExportMethod + appBundle.slice(end);
}

const gatedVsdxMenu = '!c.vsdxExportEnabled()||"undefined"===typeof VsdxExport&&c.isOffline()||this.addMenuItems(v,["exportVsdx"],z);';
const desktopVsdxMenu = '!window.electron&&(!c.vsdxExportEnabled()||"undefined"===typeof VsdxExport&&c.isOffline())||this.addMenuItems(v,["exportVsdx"],z);';

if (!appBundle.includes(desktopVsdxMenu)) {
  if (appBundle.split(gatedVsdxMenu).length - 1 !== 1) {
    throw new Error('Cannot safely enable the VSDX menu: app.min.js no longer matches the expected draw.io Desktop bundle.');
  }

  appBundle = appBundle.replace(gatedVsdxMenu, desktopVsdxMenu);
}

await writeFile(appBundlePath, appBundle, 'utf8');
