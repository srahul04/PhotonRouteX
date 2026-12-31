# Python API Guide

## What runs where

Photon Route X has two ways to run the same deterministic routing model:

| Demo location | Routing code | How to use it |
| --- | --- | --- |
| VS Code or Antigravity on this computer | Python API in `web_demo.py` | Start the Python server, then open the local page. |
| Docker on this computer | Python API in `web_demo.py` inside the container | Build and start the container. |
| GitHub Pages | Browser version in `app.js` | Open the hosted page. GitHub Pages serves static files and does not run Python. |

The static page selects browser mode directly. It does not request a missing endpoint or show an API warning. The local and Docker pages select Python mode and send their routing requests to the API.

## Install and start locally

Open a terminal in the project folder. Python 3.12 is the version used for the checked environment.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe web_demo.py
```

If `.venv` already exists, skip the first line. The dependency list contains `matplotlib`, which is used by the command line charts and report. The browser view also loads Three.js from jsDelivr, so allow that domain in the browser network.

Open the page at `http://127.0.0.1:8001/`. Keep the terminal open while presenting. Stop the server with `Ctrl+C`.

## Check the API response

With the server running, open this request in another browser tab:

```text
http://127.0.0.1:8001/api/simulate?grid=8&flows=14&penalty=2
```

The response is JSON. It includes the model description, loss assumptions, exact source and destination pairs, XY baseline paths, crossing-aware paths, and metrics for both route sets. The visible 3D routes and metric cards use this response.

| Query | Meaning | Accepted values |
| --- | --- | --- |
| `grid` | Grid width and height | 2 through 20 |
| `flows` | Number of source and destination pairs | 1 through 80 |
| `penalty` | Weight on previously used nodes and edges | 0 through 100 |
| `pattern` | Traffic preset | `random` or `ring` |

Example with a different workload:

```text
http://127.0.0.1:8001/api/simulate?grid=10&flows=24&penalty=4&pattern=random
```

## Run the Python API with Docker

```powershell
docker build -t photon-route-x .
docker run --rm -p 8001:8001 photon-route-x
```

Open `http://127.0.0.1:8001/` for the page or add `/api/simulate?grid=8&flows=14&penalty=2` to inspect JSON directly. Stop the container with `Ctrl+C`.

## GitHub Pages note

GitHub Pages is a static website host. It can serve the HTML, JavaScript, and images, but it cannot start the project's Python server. The hosted page runs the browser implementation directly and keeps the same deterministic flow generator and route formulas. To demonstrate the Python API itself, use the local server or Docker.

## Model boundary

The API's graph and routing results are simulation outputs. Loss weights are simplified teaching assumptions. The response does not represent a foundry PDK, fabricated photonic chip, or EDA sign-off result.
