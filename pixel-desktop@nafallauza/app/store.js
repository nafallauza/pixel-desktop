// All app data in one JSON file: ~/.local/share/pixel-desktop/data.json
import GLib from 'gi://GLib';

const dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pixel-desktop']);
const file = GLib.build_filenamev([dir, 'data.json']);
let data = {};
try { data = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(file)[1])); } catch { /* first run */ }

let timer = 0;
export function flush() {
  if (timer) { GLib.source_remove(timer); timer = 0; }
  GLib.mkdir_with_parents(dir, 0o700);
  GLib.file_set_contents(file, JSON.stringify(data)); // atomic: writes a temp file then renames
}

export const store = {
  get: (k, d) => (k in data ? data[k] : d),
  set(k, v) {
    data[k] = v;
    if (!timer) timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { timer = 0; flush(); return GLib.SOURCE_REMOVE; });
  },
};
