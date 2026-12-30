import { read, months, moves } from "./parse.js?v=e89d9596";

let src = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      let json;
      const text = await data.file.text();
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("This file couldn't be read. Export it again from your phone and pick the .json file.");
      }
      src = read(json);
      self.postMessage({ id: data.id, months: months(src) });
    } else self.postMessage({ id: data.id, ...moves(src, data.from, data.to, data.privacy) });
  } catch (e) {
    self.postMessage({ id: data.id, error: e.message });
  }
};
