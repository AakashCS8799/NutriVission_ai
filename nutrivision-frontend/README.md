# NutriVision AI — frontend only
Requires Node.js 20.19+ or 22.12+. Open this folder in VS Code, run `npm install`, then `npm run dev`. Open the URL printed by Vite. `npm run build` produces dist/.

Default mode is an explicitly labelled local demo. Six illustrative food entries, manual nutrition estimates, editable goals, meal CRUD and seven-day analytics persist in browser localStorage. No real login or AI model is included. Images are previewed locally and not stored. Login/register routes are demo profile screens only. Do not enter sensitive information.

Optional API integration: copy .env.example to .env and set VITE_API_URL to the backend API prefix. Restart Vite. POST /food/analyze accepts multipart field image and returns predicted_food and confidence (0–1). POST /nutrition/estimate accepts food_id, serving_g, extra_oil_g and returns calories, protein_g, carbs_g, fat_g as numbers. Backend must allow frontend origin via CORS. Auth, meals, profile and full catalogue integration are future team handoff tasks. Reference values are not verified nutrition data. Extra oil is additional to baseline recipe and serving weight excludes extra oil.

Authentication screens: #login and #register. Configure VITE_API_URL with the API base (including /api). Register expects POST /auth/register and login POST /auth/login returning access_token or token. This is a frontend integration scaffold; protected routes, account-specific meal storage, and authenticated API requests still require integration. Demo workspace remains publicly accessible. Do not use real credentials in demo mode.
