# Third-party notices

counter.bike is distributed under the GNU Affero General Public License,
version 3 ([`LICENSE`](LICENSE)). It is built on other people's free software.
This file lists that software, where it comes from and under which license.

The installed app carries the full license texts in its `licenses` folder
(inside the app's `resources` folder), next to this file.

## Shipped inside the installer

| Component | Authors | License | Where |
|---|---|---|---|
| [Electron](https://github.com/electron/electron) | Electron contributors, GitHub Inc. | MIT | `LICENSE.electron.txt` in the app folder |
| [Chromium](https://www.chromium.org) and the libraries it bundles (inside Electron) | The Chromium Authors and others | BSD-3-Clause and others | `LICENSES.chromium.html` in the app folder |
| [Next.js](https://github.com/vercel/next.js) | Vercel, Inc. | MIT | `licenses/npm/` |
| [React](https://github.com/facebook/react) and React DOM | Meta Platforms, Inc. and affiliates | MIT | `licenses/npm/` |
| [next-intl](https://github.com/amannn/next-intl) and use-intl | Jan Amann | MIT | `licenses/npm/` |
| [sharp](https://github.com/lovell/sharp) and the prebuilt [libvips](https://github.com/libvips/libvips) it loads (used by Next.js) | Lovell Fuller and contributors | Apache-2.0 (sharp), LGPL-3.0-or-later (libvips) | `licenses/npm/` |
| The other npm packages the server needs | see each file | see `licenses/npm/INDEX.txt` | `licenses/npm/` |
| [uv](https://github.com/astral-sh/uv) | Astral Software Inc. | MIT or Apache-2.0 | `licenses/uv/` |
| [Ultralytics YOLOv8n](https://github.com/ultralytics/ultralytics) weights (`yolov8n.pt`) | Ultralytics Inc. | AGPL-3.0 | `LICENSE` |
| Bicycle model (`runs/ft_blur/weights/best.pt`), a fine-tune of YOLOv8n made by this project | Rafael Schettino, from Ultralytics' weights | AGPL-3.0 | `LICENSE` |

The scripts that built the bicycle model are in the source code
(`evaluation/build_dataset.py`, `evaluation/train_finetune.py`).

## Downloaded on the first run

The app does not ship these. On the first run it installs them on the user's
computer, from PyPI and the PyTorch index, in the versions pinned in
`requirements.txt`. Each package carries its own license text, in its
`*.dist-info` folder inside the engine's Python environment.

| Component | Authors | License |
|---|---|---|
| [Ultralytics](https://github.com/ultralytics/ultralytics) | Ultralytics Inc. | AGPL-3.0 |
| [PyTorch](https://github.com/pytorch/pytorch) and torchvision | The PyTorch contributors | BSD-3-Clause |
| [OpenCV](https://github.com/opencv/opencv) (opencv-python) | The OpenCV team and contributors | Apache-2.0 (the wheel also bundles FFmpeg under LGPL and other libraries, listed in its `LICENSE-3RD-PARTY.txt`) |
| [supervision](https://github.com/roboflow/supervision) | Roboflow | MIT |
| [NumPy](https://github.com/numpy/numpy) | NumPy Developers | BSD-3-Clause |
| [Pillow](https://github.com/python-pillow/Pillow) | Jeffrey A. Clark and contributors | MIT-CMU |
| [imageio](https://github.com/imageio/imageio) and [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) | imageio contributors | BSD-2-Clause |
| [FFmpeg](https://ffmpeg.org) (the program downloaded by imageio-ffmpeg) | The FFmpeg developers | GPL / LGPL (`ffmpeg -L` prints the license of the build) |

## Services

The vision model is reached through OpenRouter with the user's own key. It is a
paid service under its own terms, not software distributed with this program.

## Source code

The complete source of counter.bike, including everything needed to build the
installers, is at <https://github.com/rafaels-dev/counter-bike>.
