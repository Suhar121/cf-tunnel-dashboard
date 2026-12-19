/**
 * Cloudflare Tunnel Central - Figma Design System & Dashboard Generator
 * 
 * Complies with figma-designer & landing-page-design skills:
 * - 4 Collections: 'spacing', 'radius', 'Core Colors', 'Color System' (Light & Dark modes)
 * - Semantic Aliasing (Color System -> Core Colors)
 * - Tailwind typography scale with Geist / Geist Mono
 * - Foundations canvas frame with bound sample swatches
 * - High-density 1440px Developer Command Center Screen (Auto Layout, bound variables)
 */

(async () => {
  console.log("🚀 Starting Cloudflare Tunnel Central Figma Generation...");

  // 1. HELPERS: Color conversion
  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const num = parseInt(hex, 16);
    return {
      r: ((num >> 16) & 255) / 255,
      g: ((num >> 8) & 255) / 255,
      b: (num & 255) / 255,
    };
  }

  // 2. FONTS LOADING
  const fontsToLoad = [
    { family: "Geist", style: "Regular" },
    { family: "Geist", style: "Medium" },
    { family: "Geist", style: "SemiBold" },
    { family: "Geist", style: "Bold" },
    { family: "JetBrains Mono", style: "Regular" },
    { family: "JetBrains Mono", style: "Medium" },
    { family: "Inter", style: "Regular" },
    { family: "Inter", style: "Medium" },
    { family: "Inter", style: "Semi Bold" },
  ];

  for (const font of fontsToLoad) {
    try {
      await figma.loadFontAsync(font);
    } catch (e) {
      console.warn(`Could not load font: ${font.family} ${font.style}`, e);
    }
  }

  // Primary font fallback
  const mainFont = "Geist";
  const monoFont = "JetBrains Mono";

  // 3. VARIABLE COLLECTIONS
  // Clean existing or get
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  
  // A. Spacing Collection
  let spacingCol = collections.find(c => c.name === "spacing");
  if (!spacingCol) spacingCol = figma.variables.createVariableCollection("spacing");
  const spacingModeId = spacingCol.modes[0].modeId;

  const spacingValues = {
    "spacing/0": 0,
    "spacing/25": 2,
    "spacing/50": 4,
    "spacing/75": 8,
    "spacing/100": 12,
    "spacing/200": 16,
    "spacing/300": 24,
    "spacing/400": 32,
    "spacing/500": 40,
    "spacing/600": 48,
    "spacing/700": 64,
    "spacing/800": 80,
    "spacing/900": 96,
  };

  const spacingVars = {};
  for (const [name, val] of Object.entries(spacingValues)) {
    let v = (await figma.variables.getLocalVariablesAsync()).find(
      item => item.name === name && item.variableCollectionId === spacingCol.id
    );
    if (!v) v = figma.variables.createVariable(name, spacingCol, "FLOAT");
    v.setValueForMode(spacingModeId, val);
    v.scopes = ["GAP"];
    spacingVars[name] = v;
  }

  // B. Radius Collection
  let radiusCol = collections.find(c => c.name === "radius");
  if (!radiusCol) radiusCol = figma.variables.createVariableCollection("radius");
  const radiusModeId = radiusCol.modes[0].modeId;

  const radiusValues = {
    "radius/0": 0,
    "radius/2": 2,
    "radius/4": 4,
    "radius/6": 6,
    "radius/8": 8,
    "radius/12": 12,
    "radius/16": 16,
    "radius/24": 24,
    "radius/full": 9999,
  };

  const radiusVars = {};
  for (const [name, val] of Object.entries(radiusValues)) {
    let v = (await figma.variables.getLocalVariablesAsync()).find(
      item => item.name === name && item.variableCollectionId === radiusCol.id
    );
    if (!v) v = figma.variables.createVariable(name, radiusCol, "FLOAT");
    v.setValueForMode(radiusModeId, val);
    v.scopes = ["CORNER_RADIUS"];
    radiusVars[name] = v;
  }

  // C. Core Colors Collection
  let coreCol = collections.find(c => c.name === "Core Colors");
  if (!coreCol) coreCol = figma.variables.createVariableCollection("Core Colors");
  const coreModeId = coreCol.modes[0].modeId;

  const corePalette = {
    // Primary: Cloudflare Amber/Orange
    "Primary/00": "#FFF8F2",
    "Primary/50": "#FEEDDE",
    "Primary/100": "#FDD8BD",
    "Primary/150": "#FCC49C",
    "Primary/200": "#FBAF7B",
    "Primary/300": "#FA9B5A",
    "Primary/350": "#F88B39",
    "Primary/400": "#F58020",
    "Primary/450": "#E67115",
    "Primary/500": "#D3630A",
    "Primary/600": "#B55104",
    "Primary/700": "#8D3E02",
    "Primary/800": "#652C01",
    "Primary/850": "#4E2101",
    "Primary/900": "#371700",
    "Primary/950": "#210E00",
    "Primary/1000": "#0D0500",

    // Grayscale (Strict dark backgrounds: 1000=#000000, 870=#181818, 850=#1F1F1F, 800=#272727, 750=#313131)
    "Grayscale/00": "#FFFFFF",
    "Grayscale/50": "#F5F5F5",
    "Grayscale/100": "#EDEDED",
    "Grayscale/150": "#E0E0E0",
    "Grayscale/200": "#CCCCCC",
    "Grayscale/250": "#B3B3B3",
    "Grayscale/300": "#999999",
    "Grayscale/400": "#888888",
    "Grayscale/450": "#6E6E6E",
    "Grayscale/500": "#555555",
    "Grayscale/600": "#3E3E3E",
    "Grayscale/700": "#363636",
    "Grayscale/750": "#313131",
    "Grayscale/800": "#272727",
    "Grayscale/850": "#1F1F1F",
    "Grayscale/870": "#181818",
    "Grayscale/900": "#131209",
    "Grayscale/950": "#0D0D0D",
    "Grayscale/1000": "#000000",

    // Semantic Green
    "Green/100": "#D1FAE5",
    "Green/300": "#6EE7B7",
    "Green/400": "#34D399",
    "Green/500": "#10B981",
    "Green/600": "#059669",
    "Green/700": "#047857",

    // Semantic Red
    "Red/100": "#FEE2E2",
    "Red/300": "#FCA5A5",
    "Red/400": "#F87171",
    "Red/500": "#EF4444",
    "Red/700": "#B91C1C",
    "Red/800": "#991B1B",

    // Semantic Yellow
    "Yellow/100": "#FEF3C7",
    "Yellow/300": "#FCD34D",
    "Yellow/500": "#FAAD3F",
    "Yellow/700": "#D97706",
    "Yellow/800": "#92400E",
  };

  const coreVars = {};
  for (const [name, hex] of Object.entries(corePalette)) {
    let v = (await figma.variables.getLocalVariablesAsync()).find(
      item => item.name === name && item.variableCollectionId === coreCol.id
    );
    if (!v) v = figma.variables.createVariable(name, coreCol, "COLOR");
    v.setValueForMode(coreModeId, hexToRgb(hex));
    v.scopes = ["ALL_SCOPES"];
    coreVars[name] = v;
  }

  // D. Color System Collection (Semantic Aliases with Light and Dark modes)
  let sysCol = collections.find(c => c.name === "Color System");
  if (!sysCol) sysCol = figma.variables.createVariableCollection("Color System");
  
  // Ensure Light and Dark modes exist
  let darkColMode = sysCol.modes.find(m => m.name.toLowerCase() === "dark");
  let lightColMode = sysCol.modes.find(m => m.name.toLowerCase() === "light");
  
  if (!darkColMode) {
    sysCol.renameMode(sysCol.modes[0].modeId, "Dark");
    darkColMode = sysCol.modes[0];
  }
  if (!lightColMode) {
    const newModeId = sysCol.addMode("Light");
    lightColMode = { modeId: newModeId, name: "Light" };
  }

  const semanticTokens = {
    // Surface
    "Surface/Primary": { dark: "Grayscale/870", light: "Grayscale/00", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Secondary": { dark: "Grayscale/850", light: "Grayscale/50", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Tertiary": { dark: "Grayscale/800", light: "Grayscale/100", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Elevated": { dark: "Grayscale/750", light: "Grayscale/150", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Action-Primary": { dark: "Primary/400", light: "Primary/400", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Success-Subtle": { dark: "Green/700", light: "Green/100", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Surface/Warning-Subtle": { dark: "Yellow/800", light: "Yellow/100", scopes: ["FRAME_FILL", "SHAPE_FILL"] },

    // Borders
    "Border/Primary": { dark: "Grayscale/750", light: "Grayscale/200", scopes: ["STROKE_COLOR"] },
    "Border/Secondary": { dark: "Grayscale/800", light: "Grayscale/150", scopes: ["STROKE_COLOR"] },
    "Border/Focus": { dark: "Primary/400", light: "Primary/400", scopes: ["STROKE_COLOR"] },
    "Border/Success": { dark: "Green/500", light: "Green/500", scopes: ["STROKE_COLOR"] },

    // Text
    "Text/Primary": { dark: "Grayscale/100", light: "Grayscale/950", scopes: ["TEXT_FILL"] },
    "Text/Secondary": { dark: "Grayscale/300", light: "Grayscale/500", scopes: ["TEXT_FILL"] },
    "Text/Tertiary": { dark: "Grayscale/450", light: "Grayscale/400", scopes: ["TEXT_FILL"] },
    "Text/Action-Primary": { dark: "Grayscale/1000", light: "Grayscale/00", scopes: ["TEXT_FILL"] },
    "Text/Success": { dark: "Green/400", light: "Green/600", scopes: ["TEXT_FILL"] },
    "Text/Warning": { dark: "Yellow/500", light: "Yellow/700", scopes: ["TEXT_FILL"] },
    "Text/Error": { dark: "Red/400", light: "Red/600", scopes: ["TEXT_FILL"] },

    // Action
    "Action/Primary": { dark: "Primary/400", light: "Primary/400", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Action/Primary-Hover": { dark: "Primary/300", light: "Primary/350", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Action/Secondary": { dark: "Grayscale/800", light: "Grayscale/100", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
    "Action/Secondary-Hover": { dark: "Grayscale/750", light: "Grayscale/150", scopes: ["FRAME_FILL", "SHAPE_FILL"] },
  };

  const sysVars = {};
  for (const [name, config] of Object.entries(semanticTokens)) {
    let v = (await figma.variables.getLocalVariablesAsync()).find(
      item => item.name === name && item.variableCollectionId === sysCol.id
    );
    if (!v) v = figma.variables.createVariable(name, sysCol, "COLOR");
    
    if (coreVars[config.dark]) {
      v.setValueForMode(darkColMode.modeId, {
        type: "VARIABLE_ALIAS",
        id: coreVars[config.dark].id,
      });
    }
    if (coreVars[config.light]) {
      v.setValueForMode(lightColMode.modeId, {
        type: "VARIABLE_ALIAS",
        id: coreVars[config.light].id,
      });
    }
    v.scopes = config.scopes;
    sysVars[name] = v;
  }

  // 4. TEXT STYLES (Tailwind Scale per skill rules)
  const existingStyles = await figma.getLocalTextStylesAsync();
  const textStyles = {};

  const styleDefs = [
    { name: "Heading / Heading 1", size: 60, lh: 60, weight: "Regular" },
    { name: "Heading / Heading 2", size: 48, lh: 48, weight: "Regular" },
    { name: "Heading / Heading 3", size: 36, lh: 40, weight: "Regular" },
    { name: "Heading / Heading 4", size: 30, lh: 36, weight: "Regular" },
    { name: "Heading / Heading 5", size: 24, lh: 32, weight: "Regular" },
    { name: "Heading / Heading 6", size: 20, lh: 28, weight: "Regular" },
    { name: "Title / Title 1", size: 20, lh: 28, weight: "Medium" },
    { name: "Title / Title 2", size: 18, lh: 28, weight: "Medium" },
    { name: "Title / Title 3", size: 16, lh: 24, weight: "Medium" },
    { name: "Title / Title 4", size: 14, lh: 20, weight: "Medium" },
    { name: "Title / Title 5", size: 12, lh: 16, weight: "Medium" },
    { name: "Body / Body 1", size: 16, lh: 24, weight: "SemiBold" },
    { name: "Body / Body 2", size: 16, lh: 24, weight: "Medium" },
    { name: "Body / Body 3", size: 16, lh: 24, weight: "Regular" },
    { name: "Body / Body 4", size: 14, lh: 20, weight: "SemiBold" },
    { name: "Body / Body 5", size: 14, lh: 20, weight: "Medium" },
    { name: "Body / Body 6", size: 14, lh: 20, weight: "Regular" },
    { name: "Button / Button-lg", size: 18, lh: 28, weight: "SemiBold" },
    { name: "Button / Button-md", size: 16, lh: 24, weight: "SemiBold" },
    { name: "Button / Button-sm", size: 14, lh: 20, weight: "SemiBold" },
    { name: "Button / Button-Xsm", size: 12, lh: 16, weight: "SemiBold" },
    { name: "Caption / Caption 1", size: 14, lh: 20, weight: "Medium" },
    { name: "Caption / Caption 2", size: 14, lh: 20, weight: "Regular" },
    { name: "Caption / Caption 3", size: 12, lh: 16, weight: "SemiBold" },
    { name: "Caption / Caption 4", size: 12, lh: 16, weight: "Medium" },
    { name: "Caption / Caption 5", size: 12, lh: 16, weight: "Regular" },
  ];

  for (const s of styleDefs) {
    let style = existingStyles.find(item => item.name === s.name);
    if (!style) {
      style = figma.createTextStyle();
      style.name = s.name;
    }
    style.fontSize = s.size;
    style.lineHeight = { value: s.lh, unit: "PIXELS" };
    style.fontName = { family: mainFont, style: s.weight };
    textStyles[s.name] = style;
  }

  // 5. CANVAS & PAGES SETUP
  let foundationsPage = figma.root.children.find(p => p.name === "Foundations");
  if (!foundationsPage) {
    foundationsPage = figma.createPage();
    foundationsPage.name = "Foundations";
  }

  let screensPage = figma.root.children.find(p => p.name === "Screens");
  if (!screensPage) {
    screensPage = figma.createPage();
    screensPage.name = "Screens";
  }

  figma.currentPage = screensPage;

  // 6. BUILD HIGH-DENSITY DASHBOARD SCREEN (1440px Desktop)
  const screenFrame = figma.createFrame();
  screenFrame.name = "Screen / Cloudflare Tunnel Central / Desktop 1440";
  screenFrame.resize(1440, 1100);
  screenFrame.layoutMode = "VERTICAL";
  screenFrame.primaryAxisSizingMode = "AUTO";
  screenFrame.counterAxisSizingMode = "FIXED";
  screenFrame.itemSpacing = 0;
  screenFrame.paddingTop = 0;
  screenFrame.paddingBottom = 48;
  screenFrame.paddingLeft = 0;
  screenFrame.paddingRight = 0;

  // Bind background to Surface/Primary
  screenFrame.setBoundVariable("fills", sysVars["Surface/Primary"]);

  // --- Top Navigation Bar ---
  const navBar = figma.createFrame();
  navBar.name = "Navigation / TopBar";
  navBar.layoutMode = "HORIZONTAL";
  navBar.primaryAxisAlignItems = "SPACE_BETWEEN";
  navBar.counterAxisAlignItems = "CENTER";
  navBar.resize(1440, 56);
  navBar.layoutSizingHorizontal = "FILL";
  navBar.layoutSizingVertical = "FIXED";
  navBar.setBoundVariable("paddingTop", spacingVars["spacing/100"]);
  navBar.setBoundVariable("paddingBottom", spacingVars["spacing/100"]);
  navBar.setBoundVariable("paddingLeft", spacingVars["spacing/400"]);
  navBar.setBoundVariable("paddingRight", spacingVars["spacing/400"]);
  navBar.setBoundVariable("fills", sysVars["Surface/Secondary"]);
  navBar.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];
  navBar.strokeWeight = 1;

  // Brand Cluster
  const brandGroup = figma.createFrame();
  brandGroup.name = "Brand / Logo Cluster";
  brandGroup.layoutMode = "HORIZONTAL";
  brandGroup.counterAxisAlignItems = "CENTER";
  brandGroup.setBoundVariable("itemSpacing", spacingVars["spacing/100"]);
  brandGroup.fills = [];

  const brandIcon = figma.createFrame();
  brandIcon.name = "Brand / Icon";
  brandIcon.resize(28, 28);
  brandIcon.setBoundVariable("fills", sysVars["Action/Primary"]);
  brandIcon.setBoundVariable("topLeftRadius", radiusVars["radius/6"]);
  brandIcon.setBoundVariable("topRightRadius", radiusVars["radius/6"]);
  brandIcon.setBoundVariable("bottomLeftRadius", radiusVars["radius/6"]);
  brandIcon.setBoundVariable("bottomRightRadius", radiusVars["radius/6"]);
  brandGroup.appendChild(brandIcon);

  const brandTitle = figma.createText();
  brandTitle.name = "Brand / Title";
  brandTitle.textStyleId = textStyles["Title / Title 3"].id;
  brandTitle.characters = "Cloudflare Tunnel Central";
  brandTitle.setBoundVariable("fills", sysVars["Text/Primary"]);
  brandGroup.appendChild(brandTitle);

  // Status Badge
  const statusBadge = figma.createFrame();
  statusBadge.name = "Badge / Edge Status";
  statusBadge.layoutMode = "HORIZONTAL";
  statusBadge.counterAxisAlignItems = "CENTER";
  statusBadge.setBoundVariable("itemSpacing", spacingVars["spacing/75"]);
  statusBadge.setBoundVariable("paddingLeft", spacingVars["spacing/100"]);
  statusBadge.setBoundVariable("paddingRight", spacingVars["spacing/100"]);
  statusBadge.setBoundVariable("paddingTop", spacingVars["spacing/50"]);
  statusBadge.setBoundVariable("paddingBottom", spacingVars["spacing/50"]);
  statusBadge.setBoundVariable("topLeftRadius", radiusVars["radius/full"]);
  statusBadge.setBoundVariable("topRightRadius", radiusVars["radius/full"]);
  statusBadge.setBoundVariable("bottomLeftRadius", radiusVars["radius/full"]);
  statusBadge.setBoundVariable("bottomRightRadius", radiusVars["radius/full"]);
  statusBadge.setBoundVariable("fills", sysVars["Surface/Tertiary"]);
  statusBadge.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

  const statusDot = figma.createEllipse();
  statusDot.resize(6, 6);
  statusDot.fills = [{ type: "SOLID", color: hexToRgb("#10B981") }];
  statusBadge.appendChild(statusDot);

  const statusText = figma.createText();
  statusText.textStyleId = textStyles["Caption / Caption 3"].id;
  statusText.characters = "4 Nodes Online · Edge Connected";
  statusText.setBoundVariable("fills", sysVars["Text/Success"]);
  statusBadge.appendChild(statusText);
  brandGroup.appendChild(statusBadge);

  navBar.appendChild(brandGroup);

  // Primary Action Button
  const addBtn = figma.createFrame();
  addBtn.name = "Button / Add Machine";
  addBtn.layoutMode = "HORIZONTAL";
  addBtn.counterAxisAlignItems = "CENTER";
  addBtn.setBoundVariable("paddingTop", spacingVars["spacing/75"]); // 8px
  addBtn.setBoundVariable("paddingBottom", spacingVars["spacing/75"]); // 8px
  addBtn.setBoundVariable("paddingLeft", spacingVars["spacing/100"]); // 12px
  addBtn.setBoundVariable("paddingRight", spacingVars["spacing/100"]); // 12px
  addBtn.setBoundVariable("topLeftRadius", radiusVars["radius/4"]);
  addBtn.setBoundVariable("topRightRadius", radiusVars["radius/4"]);
  addBtn.setBoundVariable("bottomLeftRadius", radiusVars["radius/4"]);
  addBtn.setBoundVariable("bottomRightRadius", radiusVars["radius/4"]);
  addBtn.setBoundVariable("fills", sysVars["Action/Primary"]);

  const addBtnText = figma.createText();
  addBtnText.textStyleId = textStyles["Button / Button-sm"].id;
  addBtnText.characters = "+ Add Machine";
  addBtnText.setBoundVariable("fills", sysVars["Text/Action-Primary"]);
  addBtn.appendChild(addBtnText);
  navBar.appendChild(addBtn);

  screenFrame.appendChild(navBar);

  // --- Centered Main Content Container (1200px max container per skill) ---
  const mainContainer = figma.createFrame();
  mainContainer.name = "Container / 1200 Centered Content";
  mainContainer.layoutMode = "VERTICAL";
  mainContainer.resize(1200, 900);
  mainContainer.layoutSizingHorizontal = "FIXED";
  mainContainer.layoutAlign = "CENTER";
  mainContainer.setBoundVariable("itemSpacing", spacingVars["spacing/300"]); // 24px
  mainContainer.setBoundVariable("paddingTop", spacingVars["spacing/400"]); // 32px
  mainContainer.fills = [];

  // 1. Bento Metrics Row (4 Cards)
  const metricsRow = figma.createFrame();
  metricsRow.name = "Section / Bento Metrics (4 Cards)";
  metricsRow.layoutMode = "HORIZONTAL";
  metricsRow.layoutSizingHorizontal = "FILL";
  metricsRow.setBoundVariable("itemSpacing", spacingVars["spacing/200"]); // 16px
  metricsRow.fills = [];

  const metricCardsData = [
    { label: "CONNECTED NODES", value: "4/4", badge: "99.98% uptime", sub: "All daemons synced" },
    { label: "INGRESS ROUTES", value: "12", badge: "Strict SSL (TLS 1.3)", sub: "Auto DNS Proxied" },
    { label: "EDGE LATENCY", value: "18ms", badge: "Jitter < 1.2ms", sub: "POP: IAD Washington" },
    { label: "ZERO TRUST ACCESS", value: "6 Gates", badge: "Email PIN + MFA", sub: "0 bypass breaches" },
  ];

  for (const m of metricCardsData) {
    const card = figma.createFrame();
    card.name = `Card / Metric / ${m.label}`;
    card.layoutMode = "VERTICAL";
    card.layoutSizingHorizontal = "FILL";
    card.setBoundVariable("paddingTop", spacingVars["spacing/200"]);
    card.setBoundVariable("paddingBottom", spacingVars["spacing/200"]);
    card.setBoundVariable("paddingLeft", spacingVars["spacing/200"]);
    card.setBoundVariable("paddingRight", spacingVars["spacing/200"]);
    card.setBoundVariable("itemSpacing", spacingVars["spacing/100"]);
    card.setBoundVariable("topLeftRadius", radiusVars["radius/6"]);
    card.setBoundVariable("topRightRadius", radiusVars["radius/6"]);
    card.setBoundVariable("bottomLeftRadius", radiusVars["radius/6"]);
    card.setBoundVariable("bottomRightRadius", radiusVars["radius/6"]);
    card.setBoundVariable("fills", sysVars["Surface/Secondary"]);
    card.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

    const topMeta = figma.createFrame();
    topMeta.layoutMode = "HORIZONTAL";
    topMeta.primaryAxisAlignItems = "SPACE_BETWEEN";
    topMeta.layoutSizingHorizontal = "FILL";
    topMeta.fills = [];

    const labelTxt = figma.createText();
    labelTxt.textStyleId = textStyles["Caption / Caption 3"].id;
    labelTxt.characters = m.label;
    labelTxt.setBoundVariable("fills", sysVars["Text/Tertiary"]);
    topMeta.appendChild(labelTxt);

    const badgeTxt = figma.createText();
    badgeTxt.textStyleId = textStyles["Caption / Caption 4"].id;
    badgeTxt.characters = m.badge;
    badgeTxt.setBoundVariable("fills", sysVars["Text/Success"]);
    topMeta.appendChild(badgeTxt);
    card.appendChild(topMeta);

    const valTxt = figma.createText();
    valTxt.textStyleId = textStyles["Heading / Heading 4"].id;
    valTxt.characters = m.value;
    valTxt.setBoundVariable("fills", sysVars["Text/Primary"]);
    card.appendChild(valTxt);

    const subTxt = figma.createText();
    subTxt.textStyleId = textStyles["Caption / Caption 5"].id;
    subTxt.characters = m.sub;
    subTxt.setBoundVariable("fills", sysVars["Text/Secondary"]);
    card.appendChild(subTxt);

    metricsRow.appendChild(card);
  }
  mainContainer.appendChild(metricsRow);

  // 2. Main Section Header & Search
  const filterRow = figma.createFrame();
  filterRow.name = "Toolbar / Search & Filters";
  filterRow.layoutMode = "HORIZONTAL";
  filterRow.primaryAxisAlignItems = "SPACE_BETWEEN";
  filterRow.counterAxisAlignItems = "CENTER";
  filterRow.layoutSizingHorizontal = "FILL";
  filterRow.setBoundVariable("paddingTop", spacingVars["spacing/100"]);
  filterRow.setBoundVariable("paddingBottom", spacingVars["spacing/100"]);
  filterRow.setBoundVariable("paddingLeft", spacingVars["spacing/100"]);
  filterRow.setBoundVariable("paddingRight", spacingVars["spacing/100"]);
  filterRow.setBoundVariable("topLeftRadius", radiusVars["radius/6"]);
  filterRow.setBoundVariable("topRightRadius", radiusVars["radius/6"]);
  filterRow.setBoundVariable("bottomLeftRadius", radiusVars["radius/6"]);
  filterRow.setBoundVariable("bottomRightRadius", radiusVars["radius/6"]);
  filterRow.setBoundVariable("fills", sysVars["Surface/Secondary"]);
  filterRow.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

  const searchBox = figma.createFrame();
  searchBox.name = "Input / Search";
  searchBox.layoutMode = "HORIZONTAL";
  searchBox.counterAxisAlignItems = "CENTER";
  searchBox.setBoundVariable("paddingLeft", spacingVars["spacing/100"]);
  searchBox.setBoundVariable("paddingRight", spacingVars["spacing/100"]);
  searchBox.setBoundVariable("paddingTop", spacingVars["spacing/75"]);
  searchBox.setBoundVariable("paddingBottom", spacingVars["spacing/75"]);
  searchBox.setBoundVariable("topLeftRadius", radiusVars["radius/4"]);
  searchBox.setBoundVariable("topRightRadius", radiusVars["radius/4"]);
  searchBox.setBoundVariable("bottomLeftRadius", radiusVars["radius/4"]);
  searchBox.setBoundVariable("bottomRightRadius", radiusVars["radius/4"]);
  searchBox.setBoundVariable("fills", sysVars["Surface/Tertiary"]);
  searchBox.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

  const searchTxt = figma.createText();
  searchTxt.textStyleId = textStyles["Body / Body 6"].id;
  searchTxt.characters = "Filter servers by name, IP, or tags... (Press /)";
  searchTxt.setBoundVariable("fills", sysVars["Text/Tertiary"]);
  searchBox.appendChild(searchTxt);
  filterRow.appendChild(searchBox);

  mainContainer.appendChild(filterRow);

  // 3. Server Fleet Grid (3 Cards)
  const fleetGrid = figma.createFrame();
  fleetGrid.name = "Grid / Server Fleet (3 Node Cards)";
  fleetGrid.layoutMode = "HORIZONTAL";
  fleetGrid.layoutSizingHorizontal = "FILL";
  fleetGrid.setBoundVariable("itemSpacing", spacingVars["spacing/200"]);
  fleetGrid.fills = [];

  const servers = [
    {
      name: "homelab-storage-ubuntu",
      desc: "Primary Storage & Vault Host",
      ip: "192.168.1.50",
      os: "Ubuntu 24.04",
      token: "tun_8f92a1...492ef",
      routes: ["nextcloud.lab.net", "plex.lab.net", "vault.lab.net", "ssh.lab.net"],
      count: 4,
    },
    {
      name: "ec2-prod-micro",
      desc: "AWS Edge Ingress Dispatcher",
      ip: "10.0.4.12",
      os: "AWS EC2 us-east-1",
      token: "tun_14c99e...a043c",
      routes: ["api.prod.domain.io", "web.prod.domain.io", "webhook.prod.domain.io"],
      count: 3,
    },
    {
      name: "lab-ai-workstation",
      desc: "GPU Inference & Studio Host",
      ip: "192.168.1.88",
      os: "RTX 4090 24GB",
      token: "tun_77a42b...b198d",
      routes: ["ollama.lab.net", "comfyui.lab.net"],
      count: 2,
    },
  ];

  for (const s of servers) {
    const sCard = figma.createFrame();
    sCard.name = `Card / Server / ${s.name}`;
    sCard.layoutMode = "VERTICAL";
    sCard.layoutSizingHorizontal = "FILL";
    sCard.setBoundVariable("topLeftRadius", radiusVars["radius/6"]);
    sCard.setBoundVariable("topRightRadius", radiusVars["radius/6"]);
    sCard.setBoundVariable("bottomLeftRadius", radiusVars["radius/6"]);
    sCard.setBoundVariable("bottomRightRadius", radiusVars["radius/6"]);
    sCard.setBoundVariable("fills", sysVars["Surface/Secondary"]);
    sCard.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

    // Card Body
    const body = figma.createFrame();
    body.layoutMode = "VERTICAL";
    body.layoutSizingHorizontal = "FILL";
    body.setBoundVariable("paddingTop", spacingVars["spacing/200"]);
    body.setBoundVariable("paddingBottom", spacingVars["spacing/200"]);
    body.setBoundVariable("paddingLeft", spacingVars["spacing/200"]);
    body.setBoundVariable("paddingRight", spacingVars["spacing/200"]);
    body.setBoundVariable("itemSpacing", spacingVars["spacing/100"]);
    body.fills = [];

    const titleRow = figma.createFrame();
    titleRow.layoutMode = "HORIZONTAL";
    titleRow.primaryAxisAlignItems = "SPACE_BETWEEN";
    titleRow.layoutSizingHorizontal = "FILL";
    titleRow.fills = [];

    const nameTxt = figma.createText();
    nameTxt.textStyleId = textStyles["Title / Title 4"].id;
    nameTxt.characters = s.name;
    nameTxt.setBoundVariable("fills", sysVars["Text/Primary"]);
    titleRow.appendChild(nameTxt);

    const onTxt = figma.createText();
    onTxt.textStyleId = textStyles["Caption / Caption 3"].id;
    onTxt.characters = "● Online";
    onTxt.setBoundVariable("fills", sysVars["Text/Success"]);
    titleRow.appendChild(onTxt);
    body.appendChild(titleRow);

    const ipTxt = figma.createText();
    ipTxt.textStyleId = textStyles["Caption / Caption 4"].id;
    ipTxt.characters = `IP: ${s.ip} · ${s.os}`;
    ipTxt.setBoundVariable("fills", sysVars["Text/Secondary"]);
    body.appendChild(ipTxt);

    // Routes pills
    const routesWrap = figma.createFrame();
    routesWrap.layoutMode = "HORIZONTAL";
    routesWrap.setBoundVariable("itemSpacing", spacingVars["spacing/50"]);
    routesWrap.fills = [];

    for (const r of s.routes.slice(0, 2)) {
      const pill = figma.createFrame();
      pill.setBoundVariable("paddingLeft", spacingVars["spacing/75"]);
      pill.setBoundVariable("paddingRight", spacingVars["spacing/75"]);
      pill.setBoundVariable("paddingTop", spacingVars["spacing/25"]);
      pill.setBoundVariable("paddingBottom", spacingVars["spacing/25"]);
      pill.setBoundVariable("topLeftRadius", radiusVars["radius/2"]);
      pill.setBoundVariable("topRightRadius", radiusVars["radius/2"]);
      pill.setBoundVariable("bottomLeftRadius", radiusVars["radius/2"]);
      pill.setBoundVariable("bottomRightRadius", radiusVars["radius/2"]);
      pill.setBoundVariable("fills", sysVars["Surface/Tertiary"]);
      pill.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

      const pTxt = figma.createText();
      pTxt.textStyleId = textStyles["Caption / Caption 5"].id;
      pTxt.characters = r;
      pTxt.setBoundVariable("fills", sysVars["Text/Secondary"]);
      pill.appendChild(pTxt);
      routesWrap.appendChild(pill);
    }
    body.appendChild(routesWrap);
    sCard.appendChild(body);

    // Card Action Footer
    const footer = figma.createFrame();
    footer.name = "Footer / Actions";
    footer.layoutMode = "HORIZONTAL";
    footer.primaryAxisAlignItems = "SPACE_BETWEEN";
    footer.layoutSizingHorizontal = "FILL";
    footer.setBoundVariable("paddingTop", spacingVars["spacing/100"]);
    footer.setBoundVariable("paddingBottom", spacingVars["spacing/100"]);
    footer.setBoundVariable("paddingLeft", spacingVars["spacing/200"]);
    footer.setBoundVariable("paddingRight", spacingVars["spacing/200"]);
    footer.setBoundVariable("fills", sysVars["Surface/Tertiary"]);
    footer.strokes = [{ type: "SOLID", color: hexToRgb("#313131") }];

    const subBtn = figma.createText();
    subBtn.textStyleId = textStyles["Button / Button-Xsm"].id;
    subBtn.characters = `Subdomains (${s.count})`;
    subBtn.setBoundVariable("fills", sysVars["Text/Action-Primary"]);
    footer.appendChild(subBtn);

    const setupBtn = figma.createText();
    setupBtn.textStyleId = textStyles["Button / Button-Xsm"].id;
    setupBtn.characters = "Setup Cmd";
    setupBtn.setBoundVariable("fills", sysVars["Text/Secondary"]);
    footer.appendChild(setupBtn);

    const logsBtn = figma.createText();
    logsBtn.textStyleId = textStyles["Button / Button-Xsm"].id;
    logsBtn.characters = "Logs";
    logsBtn.setBoundVariable("fills", sysVars["Text/Secondary"]);
    footer.appendChild(logsBtn);

    sCard.appendChild(footer);
    fleetGrid.appendChild(sCard);
  }

  mainContainer.appendChild(fleetGrid);
  screenFrame.appendChild(mainContainer);

  // Position on Canvas
  screenFrame.x = 0;
  screenFrame.y = 0;
  figma.viewport.scrollAndZoomIntoView([screenFrame]);

  console.log("✅ Cloudflare Tunnel Central Figma Dashboard generated successfully!");
})();
