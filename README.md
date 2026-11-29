# Hand Cricket Arena

A mobile-first, real-time online multiplayer Hand Cricket game powered by **React + TypeScript + Vite** and **Supabase** (PostgreSQL, Anonymous Auth, Realtime, and Row Level Security), ready for **Capacitor Android APK** builds.

---

## 1. Environment Variables

Create a `.env` file in the project root (copy `.env.example`):

```env
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
```

> **Security Note:** Never put `SUPABASE_SERVICE_ROLE_KEY` in `.env` or any `VITE_*` variable. Only the public `anon` key is used in the browser/mobile app; all security is enforced by PostgreSQL Row Level Security (RLS) and `SECURITY DEFINER` RPCs.

---

## 2. Step-by-Step Supabase Setup

1. **Create a Supabase Project**
   - Go to [supabase.com](https://supabase.com) and create a new project.
2. **Enable Anonymous Authentication**
   - In Supabase Dashboard, go to **Authentication → Providers** (or **Sign In / Providers**).
   - Enable **Anonymous Sign-Ins** (`Allow anonymous sign-ins`).
   - Save changes.
3. **Run the SQL Setup Script**
   - Open **SQL Editor → New Query** in Supabase Dashboard.
   - Paste the entire contents of `supabase/schema.sql` and click **Run**.
   - This creates:
     - Tables: `profiles`, `matches`, `match_players`, `match_moves`, `match_chat`
     - Indexes & foreign key constraints
     - Strict Row Level Security (RLS) policies on all 5 tables
     - Atomic server-authoritative RPCs (`create_match`, `join_match`, `update_match_settings`, `submit_toss_move`, `choose_toss_decision`, `submit_play_move`, `send_chat_message`, `forfeit_match`)
     - Realtime publication for `matches`, `match_players`, and `match_chat`
4. **Add Environment Variables**
   - Copy your **Project URL** and **anon public key** from **Project Settings → API** into `.env`.
5. *(Optional)* **Deploy Edge Function**
   - The app resolves turns atomically using the PostgreSQL RPCs in `supabase/schema.sql` (zero cold starts + `FOR UPDATE` row locking). If you also want an HTTP Edge Function endpoint, run:
     ```bash
     supabase functions deploy resolve-turn
     ```

---

## 3. Running the App Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 4. Testing Real Multiplayer Using Two Different Phones

1. Host the Vite dev server on your local network or deploy to a HTTPS URL (e.g., Vercel, Netlify, or Cloud Run).
   - Local Wi-Fi testing: run `npm run dev` (already binds to `--host=0.0.0.0 --port=3000`) and open `http://<YOUR_COMPUTER_LOCAL_IP>:3000` on both phones.
2. **Phone A**:
   - Opens the app (automatically gets a real Supabase anonymous account).
   - Sets a username if desired, taps **Create Room**, selects `2`, `5`, or `10` overs, and shares the 6-character room code.
3. **Phone B**:
   - Opens the app on a different device/browser (gets a distinct Supabase user ID).
   - Taps **Join Room** and enters the 6-character code.
4. **Live Match**:
   - Both phones connect via Supabase Realtime + Presence.
   - Complete the Odd/Even Toss, choose Bat/Bowl, play simultaneous 1–6 turns, and chat live!

---

## 5. Capacitor Android APK Compatibility

A pre-configured `capacitor.config.ts` is included in the root directory. To package into an Android APK:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Build the signed or debug APK from Android Studio (`Build → Build Bundle(s) / APK(s) → Build APK(s)`).
