import js from "@eslint/js"
import globals from "globals"
import tseslint from "typescript-eslint"

const ROOT = import.meta.dirname

// Each folder of src/ with the folders it may import. Whatever a row leaves out is refused, and so are the entry
// files, which wire the rest. World code (dom: false) never touches the page, so it also runs in a worker or under Node.
const LAYERS = {
  platform: { mayImport: [], dom: true },
  art: { mayImport: [], dom: false },
  geo: { mayImport: ["platform"], dom: false },
  map: { mayImport: ["geo", "platform"], dom: false },
  decor: { mayImport: ["art", "map", "geo", "platform"], dom: false },
  life: { mayImport: ["art", "decor", "map", "geo", "platform"], dom: false },
  meshing: { mayImport: ["art", "decor", "map", "geo", "platform"], dom: false },
  render: { mayImport: ["art", "life", "meshing", "map", "geo", "platform", "three"], dom: true },
  ui: { mayImport: ["art", "map", "geo", "platform"], dom: true }
}
const FOLDERS = Object.keys(LAYERS)
// The files a page or a worker starts from: they sit directly in src/ and wire the folders together.
const ENTRIES = ["main", "mapWorker"]

// Kept in one place: a block that sets no-restricted-syntax again replaces these instead of adding to them.
const RESTRICTED_SYNTAX = [
  { selector: "ExportDefaultDeclaration", message: "Use named exports only." },
  { selector: "TSEnumDeclaration", message: "Use a string-literal union instead of an enum." }
]

const USE_SEAM =
  "Only src/platform/ may read the clock, draw a random number, schedule a frame or a timer, or reach the network: take a seam instead."
const SEAM_NAMES = [
  "performance",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "setTimeout",
  "setInterval",
  "clearTimeout",
  "clearInterval",
  "queueMicrotask",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource"
]
const SEAM_GLOBALS = SEAM_NAMES.map((name) => ({ name, message: USE_SEAM }))
const SEAM_PROPERTIES = [
  { object: "Math", property: "random", message: USE_SEAM },
  { object: "Date", property: "now", message: USE_SEAM },
  { object: "crypto", property: "getRandomValues", message: USE_SEAM },
  { object: "crypto", property: "randomUUID", message: USE_SEAM }
]
const SEAM_SYNTAX = [
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: USE_SEAM },
  {
    selector: `MemberExpression[object.name=/^(window|globalThis|self)$/][property.name=/^(${SEAM_NAMES.join("|")})$/]`,
    message: USE_SEAM
  },
  // three.js keeps its own clocks, which read performance.now(), whether imported by name or reached as THREE.Clock.
  { selector: "ImportDeclaration[source.value='three'] > ImportSpecifier[imported.name=/^(Clock|Timer)$/]", message: USE_SEAM },
  { selector: "MemberExpression[property.name=/^(Clock|Timer)$/]", message: USE_SEAM }
]

const NO_DOM = "World code never touches the page: the renderer or the interface hands it what it needs."
const DOM_GLOBALS = ["window", "document", "navigator", "location", "localStorage", "sessionStorage", "self"].map((name) => ({
  name,
  message: NO_DOM
}))

/** The import patterns refused to one folder of src/: every other folder it does not list, main.ts, and three.js unless listed. */
function refusedImports(folder) {
  const { mayImport } = LAYERS[folder]
  const others = FOLDERS.filter((other) => other !== folder && !mayImport.includes(other))
  const patterns = []
  if (others.length > 0) {
    patterns.push({
      regex: String.raw`(^|/)\.\./(.*/)?(${others.join("|")})(/|$)`,
      message: `src/${folder}/ may import only ${mayImport.length > 0 ? mayImport.join(", ") : "its own files"}. See LAYERS in eslint.config.js.`
    })
  }
  patterns.push({
    regex: String.raw`(^|/)\.\./(.*/)?(${ENTRIES.join("|")})(\.ts)?$`,
    message: "Nothing imports an entry file: it wires the rest."
  })
  if (!mayImport.includes("three")) {
    patterns.push({ regex: "^three(/|$)", message: `src/${folder}/ never imports three.js: only src/render/ draws.` })
  }
  return patterns
}

/** The four restriction rules for one kind of file, built whole: ESLint keeps a single setting per rule and file. */
function restrict({ patterns = [], seams = true, dom = true }) {
  return {
    "no-restricted-imports": ["error", { patterns }],
    "no-restricted-globals": ["error", ...(seams ? SEAM_GLOBALS : []), ...(dom ? [] : DOM_GLOBALS)],
    "no-restricted-properties": ["error", ...(seams ? SEAM_PROPERTIES : [])],
    "no-restricted-syntax": ["error", ...RESTRICTED_SYNTAX, ...(seams ? SEAM_SYNTAX : [])]
  }
}

export default tseslint.config(
  { ignores: ["**/node_modules/**", "dist/**", "test-results/**", "playwright-report/**", "screenshots/**", "reference/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        // The promise rules below need types. The config files that are in no tsconfig are checked against the root one.
        projectService: { allowDefaultProject: ["eslint.config.js"], defaultProject: "tsconfig.json" },
        tsconfigRootDir: ROOT
      }
    },
    rules: {
      eqeqeq: "error",
      "no-var": "error",
      "prefer-const": "error",
      "prefer-template": "error",
      "no-restricted-syntax": ["error", ...RESTRICTED_SYNTAX],
      // By default the rule lets @ts-expect-error through when a description follows it.
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": true }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }]
    }
  },
  {
    files: ["src/**"],
    rules: { "no-console": ["error", { allow: ["warn", "error"] }] }
  },
  ...FOLDERS.map((folder) => ({
    files: [`src/${folder}/**`],
    rules: restrict({ patterns: refusedImports(folder), seams: folder !== "platform", dom: LAYERS[folder].dom })
  })),
  {
    files: ["src/*/**"],
    ignores: FOLDERS.map((folder) => `src/${folder}/**`),
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Program", message: "A new folder of src/ needs a row in LAYERS (eslint.config.js) first." }
      ]
    }
  },
  {
    files: ["src/*.ts"],
    ignores: ENTRIES.map((entry) => `src/${entry}.ts`),
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message: "Only entry files sit directly in src/: put this file in a folder of LAYERS, or add it to ENTRIES."
        }
      ]
    }
  },
  {
    // The data scripts run under Node, by hand: they may fetch and print, and take only the world code of src/.
    files: ["scripts/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: String.raw`(^|/)src/(${[...FOLDERS.filter((folder) => LAYERS[folder].dom), ...ENTRIES].join("|")})(/|\.ts|$)`,
              message: "A script takes only the world code of src/: the folders that never touch the page."
            }
          ]
        }
      ]
    }
  },
  {
    // Unit tests replay a fixed clock and seed; only the browser tests wait on a real page.
    files: ["test/**"],
    rules: restrict({})
  },
  {
    files: ["**/*.config.{js,ts}"],
    rules: { "no-restricted-syntax": "off" }
  }
)
