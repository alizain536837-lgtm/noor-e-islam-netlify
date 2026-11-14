// Local dev server (NOT used on Netlify — the function wrapper in
// netlify/functions/api.ts is the production entry point).
import { app } from "./app";

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`Noor e Islam API listening on http://localhost:${port}`);
});
