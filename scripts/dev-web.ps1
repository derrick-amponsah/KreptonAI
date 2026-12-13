# Live-reloading web app on http://localhost:3200, talking to the API container on :4100.
# Uses the node_modules already on this machine: no image build, no package downloads.
# Edit a file and the browser updates in about a second. Rebuild the image only when you want to ship.
$env:API_PUBLIC_URL = "http://localhost:4100"
pnpm --filter web exec next dev -p 3200
