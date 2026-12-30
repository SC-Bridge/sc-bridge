import frontend from './frontend/tailwind.config.js'

// The root build (vite with the Cloudflare plugin) compiles the frontend's CSS
// too, so it uses the frontend's Tailwind config, with paths from the repo
// root. Deploys serve frontend/dist; this keeps the root build building the
// same CSS (frontend/src/styles/rootTailwind.test.js checks it).
/** @type {import('tailwindcss').Config} */
export default {
  ...frontend,
  content: ['./index.html', './frontend/index.html', './frontend/src/**/*.{js,jsx}'],
}
