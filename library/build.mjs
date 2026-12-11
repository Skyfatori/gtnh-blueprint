// Bundles the library to dist/ (ESM, React external) and a standalone demo.
import { build } from "esbuild";

// Resolve react/react-dom to window.React / window.ReactDOM (UMD globals for
// the IIFE build); react/jsx-runtime goes through window.React's runtime shim
// exposed by the jsx-runtime UMD equivalent below.
const globalReact = {
  name: "global-react",
  setup(build) {
    build.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "react-global" }));
    build.onResolve({ filter: /^react-dom$/ }, () => ({ path: "react-dom", namespace: "react-global" }));
    build.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "react-jsx-runtime", namespace: "react-global" }));
    build.onLoad({ filter: /.*/, namespace: "react-global" }, (args) => ({
      contents: `module.exports = ${args.path === "react-jsx-runtime"
        ? `(() => { const R = (typeof window !== "undefined" && window.React) || { Fragment: Symbol.for("react.fragment") }; ` +
          `function jsx(type, props, key) { const c = []; if (props && props.children !== undefined) c.push(props.children); ` +
          `return { $$typeof: Symbol.for("react.element"), type, key: key === undefined ? null : "" + key, ref: (props && props.ref) || null, props: { ...(props || {}), children: c.length <= 1 ? c[0] : c }, _owner: null }; } ` +
          `return { jsx, jsxs: jsx, Fragment: R.Fragment }; })()`
        : args.path === "react" ? "(typeof window !== \"undefined\" ? window.React : undefined)" : "(typeof window !== \"undefined\" ? window.ReactDOM : undefined)"};`,
      loader: "js",
    }));
  },
};

const common = { bundle: true, jsx: "automatic", loader: { ".png": "dataurl" }, logLevel: "warning", target: "es2020", plugins: [globalReact] };
await build({ ...common, entryPoints: ["src/index.ts"], format: "esm", outfile: "dist/index.js",
  external: ["react", "react-dom", "react/jsx-runtime"] });
await build({ ...common, entryPoints: ["demo/demo.tsx"], format: "iife", outfile: "demo/demo.js" });
await build({ ...common, entryPoints: ["src/shell-entry.ts"], format: "iife", globalName: "GtnhBlueprint", outfile: "dist/gtnh-blueprint.js" });
console.log("built dist/index.js, demo/demo.js and dist/gtnh-blueprint.js");