// assets.js: where the park pictures and field plans are served from.
//
// By default they are the parks/ folder beside these modules. A site that
// bundles the modules serves its own copy (tools/export_assets.mjs writes one)
// and says where, before it draws a park:
//
//   setAssetBase('/visualizer/');

// Not `new URL('./', import.meta.url)`: bundlers try to resolve that as a file.
let base = import.meta.url.slice(0, import.meta.url.lastIndexOf('/') + 1);

/** @param {string} url  the folder that holds parks/ */
export function setAssetBase(url) {
  base = url.endsWith('/') ? url : `${url}/`;
}

/** @param {string} file  a file in parks/ */
export const parkAsset = (file) => `${base}parks/${encodeURIComponent(file)}`;
