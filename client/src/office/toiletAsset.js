// Same authored payloads used by the server; no duplicate GLB source.
export const toiletAssets = [
  {
    "id": "toilet-ceramic-v1",
    "kind": "toilet",
    "label": "陶瓷馬桶",
    "w": 0.5,
    "d": 1,
    "seatTop": null,
    "sha256": "63524d379844f95995dbfc7bc2afefab68d66facc315a120f44d68e04d15c7c1",
    "bytes": 800364,
    "variant": "standard",
    "instanced": true,
    "color": null,
    "always": true
  },
  {
    "id": "toilet-ceramic-v1-lite",
    "kind": "toilet",
    "label": "陶瓷馬桶",
    "w": 0.5,
    "d": 1,
    "seatTop": null,
    "sha256": "953cfa77f96d005dcfca1c647a6fbc0809bcfca3d6b2e059bf5c2d975b740109",
    "bytes": 330568,
    "variant": "lite",
    "instanced": true,
    "color": null,
    "always": true
  }
];
export async function toiletPayload(asset){
  return (asset.variant === "lite"
    ? await import("../../../server/src/assets/furniture/toilet-ceramic-v1-lite.ts")
    : await import("../../../server/src/assets/furniture/toilet-ceramic-v1.ts")).payload;
}
