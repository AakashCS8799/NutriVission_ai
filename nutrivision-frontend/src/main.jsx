import Auth from './Auth.jsx';
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Leaf,
  LayoutDashboard,
  ScanLine,
  History,
  ChartNoAxesCombined,
  UserRound,
  Menu,
  Plus,
  Upload,
  Trash2,
  LogOut,
  ArrowRight,
  Camera,
  Check,
  Utensils,
} from 'lucide-react';
import './style.css';

const DEFAULT_FOODS = [
  ['dal', 'Dal', 115, 6.5, 16, 2.5],
  ['rice', 'Cooked rice', 130, 2.7, 28, 0.3],
  ['roti', 'Roti', 260, 9, 48, 4],
  ['paneer_curry', 'Paneer curry', 200, 10, 8, 14],
  ['idli', 'Idli', 145, 4.5, 28, 1.5],
  ['biryani', 'Biryani', 170, 4, 27, 5],
];

const keys = ['calories', 'protein_g', 'carbs_g', 'fat_g'];
const labels = ['Calories', 'Protein', 'Carbs', 'Fat'];
const units = ['kcal', 'g', 'g', 'g'];

const day = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const read = (k, v) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? v;
  } catch {
    return v;
  }
};

const sum = (ms) => keys.map((k) => ms.reduce((s, m) => s + Number(m[k] || 0), 0));
const fmt = (n) => Number(n).toFixed(1).replace(/\.0$/, '');

const nav = [
  ['dashboard', 'Overview', LayoutDashboard],
  ['scan', 'Food scanner', ScanLine],
  ['history', 'Meal history', History],
  ['analytics', 'Analytics', ChartNoAxesCombined],
  ['profile', 'Profile', UserRound],
];

const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const r = await fetch(api + path, {
    credentials: 'include',
    ...options,
  });
  const text = await r.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!r.ok) {
    const err = new Error(data.error || data.message || `Server returned ${r.status}`);
    err.status = r.status;
    throw err;
  }
  return data;
}

function formatDishLabel(key) {
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function App() {
  const [page, P] = useState(location.hash.slice(1) || 'home');
  const [menu, M] = useState(false);
  const [profile, S] = useState(() =>
    read('nv-profile', { name: 'Guest', email: '', goals: [2000, 100, 250, 65] })
  );
  const [foods, setFoods] = useState(DEFAULT_FOODS);
  const [meals, T] = useState(() => read('nv-meals', []));
  const [food, F] = useState('dal');
  const [grams, G] = useState(200);
  const [oil, O] = useState(0);
  const [type, Y] = useState('Lunch');
  const [file, I] = useState(null);
  const [preview, V] = useState('');
  const [result, R] = useState(null);
  const [message, Q] = useState('');
  const [busy, B] = useState(false);
  const [edit, E] = useState(null);
  const [filter, H] = useState('');
  const [prediction, J] = useState('');
  const [scanMeta, setScanMeta] = useState({ image: null, predicted_dish: null, confidence: null });

  useEffect(() => {
    const f = () => P(location.hash.slice(1) || 'home');
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  useEffect(() => {
    localStorage.setItem('nv-meals', JSON.stringify(meals));
  }, [meals]);

  useEffect(() => {
    localStorage.setItem('nv-profile', JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    if (!file) {
      V('');
      return;
    }
    const u = URL.createObjectURL(file);
    V(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // Load seeded dishes and user's SQLite meals when authenticated
  useEffect(() => {
    if (!api || ['home', 'login', 'register'].includes(page)) return;

    request('/foods')
      .then((data) => {
        const list = data.foods || [];
        if (list.length > 0) {
          const mapped = list.map((item) => [
            item.key,
            item.display_name || formatDishLabel(item.key),
            Number(item.kcal_100g ?? 150),
            Number(item.protein_100g ?? 5),
            Number(item.carbs_100g ?? 20),
            Number(item.fat_100g ?? 5),
          ]);
          setFoods(mapped);
          if (!mapped.some((f) => f[0] === food)) {
            F(mapped[0][0]);
          }
        }
      })
      .catch((err) => {
        if (err.status === 401) {
          Q('Session expired or not signed in. Please sign in to connect to your database.');
        }
      });

    request('/meals?per_page=50')
      .then((data) => {
        const list = data.meals || [];
        const mapped = list.map((m) => ({
          id: String(m.id),
          food: m.dish || m.food_key || 'dal',
          name: m.display_name || formatDishLabel(m.dish || m.food_key),
          grams: Number(m.serving_g ?? 100),
          oil: Number(m.extra_oil_g ?? 0),
          type: m.meal_type || 'Meal',
          date: (m.created_at || day()).slice(0, 10),
          calories: Number(m.calories ?? 0),
          protein_g: Number(m.protein_g ?? m.protein ?? 0),
          carbs_g: Number(m.carbs_g ?? m.carbs ?? 0),
          fat_g: Number(m.fat_g ?? m.fat ?? 0),
        }));
        T(mapped);
      })
      .catch(() => {});
  }, [page]);

  function go(p) {
    location.hash = p;
    P(p);
    M(false);
    Q('');
  }

  const today = meals.filter((m) => m.date === day());
  const totals = sum(today);
  const selected = foods.find((f) => f[0] === food) || foods[0];

  function change(fn, v) {
    fn(v);
    R(null);
  }

  async function analyze() {
    if (!api) {
      Q('AI is not connected. Select the dish manually.');
      return;
    }
    if (!file) return;
    B(true);
    Q('');
    try {
      const body = new FormData();
      body.append('image', file);
      const data = await request('/predict', { method: 'POST', body });

      const top = Array.isArray(data.predictions) ? data.predictions[0] : null;
      if (!top || !top.dish) {
        throw new Error('No matching dish found in database for this image.');
      }

      if (!foods.some((f) => f[0] === top.dish)) {
        setFoods((prev) => [
          ...prev,
          [top.dish, top.display_name || formatDishLabel(top.dish), 160, 6, 22, 5],
        ]);
      }

      F(top.dish);
      R(null);
      setScanMeta({
        image: data.image || null,
        predicted_dish: top.dish,
        confidence: typeof top.confidence === 'number' ? top.confidence : null,
      });

      const pct = Math.round((top.confidence || 0) * 100);
      const lowNote = data.low_confidence ? ' (low confidence — verify dish)' : '';
      J(`${top.display_name || formatDishLabel(top.dish)} · ${pct}% confidence${lowNote}`);
    } catch (e) {
      if (e.status === 401) {
        Q('Please sign in first so Flask can authenticate your session.');
      } else {
        Q(e.message);
      }
    } finally {
      B(false);
    }
  }

  async function estimate(e) {
    e.preventDefault();
    B(true);
    Q('');
    try {
      let values;
      if (api) {
        values = await request('/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dish: food,
            serving_g: Number(grams),
            extra_oil_g: Number(oil),
          }),
        });
      } else {
        values = Object.fromEntries(
          keys.map((k, i) => [
            k,
            (selected[i + 2] * Number(grams)) / 100 + (i === 0 ? 9 * Number(oil) : i === 3 ? Number(oil) : 0),
          ])
        );
      }
      R(values);
    } catch (e) {
      if (e.status === 401) {
        Q('Please sign in first to calculate nutrition from the backend.');
      } else {
        Q(e.message);
      }
    } finally {
      B(false);
    }
  }

  async function save() {
    if (!result) return;
    B(true);
    Q('');
    try {
      const mealDate = edit ? meals.find((m) => m.id === edit)?.date || day() : day();
      let savedId = edit || crypto.randomUUID();

      if (api) {
        if (edit && /^\d+$/.test(String(edit))) {
          await request(`/meals/${edit}`, { method: 'DELETE' });
        }

        const payload = {
          dish: food,
          serving_g: Number(grams),
          extra_oil_g: Number(oil),
          meal_type: type,
        };
        if (scanMeta.image) payload.image = scanMeta.image;
        if (scanMeta.predicted_dish) payload.predicted_dish = scanMeta.predicted_dish;
        if (scanMeta.confidence !== null) payload.confidence = scanMeta.confidence;

        const saved = await request('/meals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (saved?.meal?.id) {
          savedId = String(saved.meal.id);
        }
      }

      const localMeal = {
        ...result,
        id: savedId,
        food,
        name: selected[1],
        grams: Number(grams),
        oil: Number(oil),
        type,
        date: mealDate,
      };

      T((old) => (edit ? old.map((x) => (x.id === edit ? localMeal : x)) : [localMeal, ...old]));
      setScanMeta({ image: null, predicted_dish: null, confidence: null });
      E(null);
      R(null);
      go('history');
    } catch (e) {
      if (e.status === 401) {
        Q('Not signed in! Click "Exit workspace" -> "Sign in" so Flask can save meals to your account.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        Q(e.message);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      B(false);
    }
  }

  async function removeMeal(mealId) {
    if (!confirm('Delete this meal?')) return;
    if (api && /^\d+$/.test(String(mealId))) {
      try {
        await request(`/meals/${mealId}`, { method: 'DELETE' });
      } catch (e) {
        Q(e.message);
        return;
      }
    }
    T((old) => old.filter((x) => x.id !== mealId));
  }

  function start(m) {
    E(m?.id || null);
    F(m?.food || foods[0][0]);
    G(m?.grams || 200);
    O(m?.oil || 0);
    Y(m?.type || 'Lunch');
    I(null);
    J('');
    R(null);
    setScanMeta({ image: null, predicted_dish: null, confidence: null });
    go('scan');
  }

  function cards(values) {
    return (
      <div className="metrics">
        {labels.map((l, i) => (
          <article className="card" key={l}>
            <small>{l}</small>
            <h2>
              {fmt(values[i])} <span>{units[i]}</span>
            </h2>
            <div className="track">
              <i style={{ width: Math.min(100, (values[i] / profile.goals[i]) * 100) + '%' }} />
            </div>
            <small>
              Goal {profile.goals[i]} {units[i]}
            </small>
          </article>
        ))}
      </div>
    );
  }

  function rows(ms) {
    return ms.length ? (
      <div className="meal-list">
        {ms.map((m) => (
          <div className="meal" key={m.id}>
            <div className="meal-icon">
              <Utensils size={20} />
            </div>
            <div className="grow">
              <strong>{m.name}</strong>
              <small>
                {m.type} · {m.date} · {m.grams} g
              </small>
            </div>
            <strong>{fmt(m.calories)} kcal</strong>
            <button className="ghost" onClick={() => start(m)}>
              Edit
            </button>
            <button className="ghost" aria-label="Delete meal" onClick={() => removeMeal(m.id)}>
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>
    ) : (
      <p className="empty">No meals logged yet. Add your first meal to get started.</p>
    );
  }

  if (['home', 'login', 'register'].includes(page)) {
    return (
      <div className="landing">
        <header>
          <a className="brand" href="#home">
            <Leaf /> NutriVision <b>AI</b>
          </a>
          <div className="auth-nav">
            <button className="ghost" onClick={() => go('login')}>
              Sign in
            </button>
            <button onClick={() => go('register')}>Register</button>
          </div>
        </header>
        {page === 'home' ? (
          <section className="hero">
            <div>
              <span className="eyebrow">INDIAN FOOD · SMARTER TRACKING</span>
              <h1>
                Understand every <em>bite.</em>
              </h1>
              <p>Recognize Indian meals, adjust portions and cooking oil, and track your nutrition in one place.</p>
              <button onClick={() => go('register')}>
                Get started <ArrowRight size={18} />
              </button>{' '}
              <button className="ghost" onClick={() => go('dashboard')}>
                Explore demo
              </button>
              <p className="muted">Frontend demo · no account required</p>
            </div>
            <div className="hero-art">
              <Leaf size={100} />
              <h2>Scan. Analyze. Nourish.</h2>
              <p>Built for everyday Indian meals.</p>
            </div>
          </section>
        ) : (
          <Auth
            key={page}
            register={page === 'register'}
            go={go}
            api={api}
            onSuccess={({ name, email, token }) => {
              sessionStorage.setItem('nv-token', token);
              S((old) => ({ ...old, name, email }));
              go('dashboard');
            }}
          />
        )}
        <footer>NutriVision AI · Student research project</footer>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className={menu ? 'open' : ''}>
        <a className="brand" href="#home">
          <Leaf /> NutriVision <b>AI</b>
        </a>
        <small className="section-label">WORKSPACE</small>
        {nav.map(([id, l, Icon]) => (
          <button key={id} className={'nav ' + (page === id ? 'active' : '')} onClick={() => go(id)}>
            <Icon size={20} />
            {l}
          </button>
        ))}
        <div className="sidebottom">
          <small>BACKEND STATUS</small>
          <p>{api ? 'Flask API connected' : 'Local demo mode'}</p>
          <button
            className="nav"
            onClick={async () => {
              if (api) {
                try {
                  await request('/auth/logout', { method: 'POST' });
                } catch {}
              }
              sessionStorage.removeItem('nv-token');
              go('home');
            }}
          >
            <LogOut size={18} /> Exit workspace
          </button>
        </div>
      </aside>
      <main>
        <header className="top">
          <button className="ghost mobile" onClick={() => M(!menu)} aria-label="Toggle navigation">
            <Menu />
          </button>
          <span>Workspace / {nav.find((n) => n[0] === page)?.[1] || 'Overview'}</span>
          <button className="ghost" onClick={() => go('profile')}>
            <UserRound size={20} /> {profile.name}
          </button>
        </header>
        <div className="content">
          <div className="notice">
            {api
              ? `Connected to ${api}`
              : 'Demo mode · nutrition values are illustrative; AI and backend authentication are not connected.'}
          </div>
          {message && (
            <p role="status" className="notice">
              {message}
            </p>
          )}
          {page === 'dashboard' && (
            <>
              <div className="heading">
                <div>
                  <small>{new Date().toLocaleDateString(undefined, { dateStyle: 'full' })}</small>
                  <h1>Hello, {profile.name}.</h1>
                  <p>Here is your nutrition overview for today.</p>
                </div>
                <button onClick={() => start()}>
                  <Plus size={18} /> Log meal
                </button>
              </div>
              {cards(totals)}
              <div className="two">
                <article className="card">
                  <h2>Daily energy</h2>
                  <div
                    className="ring"
                    style={{
                      background: `conic-gradient(#16865e ${Math.min(100, (totals[0] / profile.goals[0]) * 100)}%, #e8efeb 0)`,
                    }}
                  >
                    <div>
                      <strong>{fmt(totals[0])}</strong>
                      <small>of {profile.goals[0]} kcal</small>
                    </div>
                  </div>
                </article>
                <article className="card scanpromo">
                  <Camera size={40} />
                  <h2>What's on your plate?</h2>
                  <p>Upload a photo and confirm your meal to estimate nutrition.</p>
                  <button onClick={() => start()}>
                    Open scanner <ArrowRight size={18} />
                  </button>
                </article>
              </div>
              <article className="card">
                <h2>Today's meals</h2>
                {rows(today)}
              </article>
            </>
          )}
          {page === 'scan' && (
            <>
              <h1>{edit ? 'Edit meal' : 'Food scanner'}</h1>
              <p>Upload a photo or select a dish manually.</p>
              <div className="two">
                <article className="card">
                  <h2>Food photo</h2>
                  <label className="upload">
                    {preview ? (
                      <img src={preview} alt="Selected food" />
                    ) : (
                      <>
                        <Upload size={36} />
                        <strong>Choose a food image</strong>
                        <small>JPEG or PNG · up to 5 MB</small>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={(e) => {
                        const f = e.target.files[0];
                        if (f && f.size <= 5242880 && ['image/jpeg', 'image/png'].includes(f.type)) {
                          I(f);
                          J('');
                        } else {
                          Q('Choose a valid JPG or PNG image under 5 MB');
                        }
                      }}
                    />
                  </label>
                  <button disabled={!file || busy} onClick={analyze}>
                    Analyze image
                  </button>
                  <p>{prediction}</p>
                </article>
                <form className="card" onSubmit={estimate}>
                  <h2>Confirm meal details</h2>
                  <label>
                    Dish
                    <select value={food} onChange={(e) => change(F, e.target.value)}>
                      {foods.map((f) => (
                        <option key={f[0]} value={f[0]}>
                          {f[1]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Baseline serving (g)
                    <input
                      type="number"
                      min="1"
                      max="2000"
                      required
                      value={grams}
                      onChange={(e) => change(G, e.target.value)}
                    />
                  </label>
                  <label>
                    Extra oil beyond reference recipe (g)
                    <input
                      type="number"
                      min="0"
                      max="200"
                      required
                      value={oil}
                      onChange={(e) => change(O, e.target.value)}
                    />
                  </label>
                  <label>
                    Meal type
                    <select value={type} onChange={(e) => Y(e.target.value)}>
                      {['Breakfast', 'Lunch', 'Snack', 'Dinner'].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <button disabled={busy}>{busy ? 'Calculating…' : 'Calculate nutrition'}</button>
                </form>
              </div>
              {result && (
                <article className="card">
                  <h2>Estimated nutrition</h2>
                  {cards(keys.map((k) => result[k]))}
                  <button disabled={busy} onClick={save}>
                    <Check size={18} /> Save meal
                  </button>
                </article>
              )}
            </>
          )}
          {page === 'history' && (
            <>
              <div className="heading">
                <div>
                  <h1>Meal history</h1>
                  <p>Review and manage your logged meals.</p>
                </div>
                <button onClick={() => start()}>
                  <Plus size={18} /> Add meal
                </button>
              </div>
              <article className="card">
                <label>
                  Filter by date
                  <input type="date" value={filter} onChange={(e) => H(e.target.value)} />
                </label>
                <button className="ghost" onClick={() => H('')}>
                  Clear filter
                </button>
                {rows(meals.filter((m) => !filter || m.date === filter))}
              </article>
            </>
          )}
          {page === 'analytics' && (
            <>
              <h1>Nutrition analytics</h1>
              <p>Your last seven days of logged meals.</p>
              {cards(
                sum(
                  meals.filter((m) => {
                    const d = new Date();
                    d.setDate(d.getDate() - 6);
                    return m.date >= day(d) && m.date <= day();
                  })
                ).map((v) => v / 7)
              )}
              <article className="card">
                <h2>Daily calories · last 7 days</h2>
                <div className="bars">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = new Date();
                    d.setDate(d.getDate() - 6 + i);
                    const v = sum(meals.filter((m) => m.date === day(d)))[0];
                    return (
                      <div key={i}>
                        <small>{fmt(v)}</small>
                        <i
                          style={{
                            height:
                              Math.min(100, (v / Math.max(profile.goals[0], ...meals.map((m) => m.calories), 1)) * 100) +
                              '%',
                          }}
                        />
                        <small>{d.toLocaleDateString(undefined, { weekday: 'short' })}</small>
                      </div>
                    );
                  })}
                </div>
                <small>Bars are capped at the chart scale. Summary cards show seven-day daily averages.</small>
              </article>
            </>
          )}
          {page === 'profile' && (
            <>
              <h1>Profile & goals</h1>
              <form
                className="card profile"
                onSubmit={(e) => {
                  e.preventDefault();
                  Q('Profile saved on this browser.');
                }}
              >
                <label>
                  Display name
                  <input required value={profile.name} onChange={(e) => S({ ...profile, name: e.target.value })} />
                </label>
                <h2>Daily targets</h2>
                {labels.map((l, i) => (
                  <label key={l}>
                    {l} ({units[i]})
                    <input
                      required
                      type="number"
                      min="1"
                      max="10000"
                      value={profile.goals[i]}
                      onChange={(e) =>
                        S({
                          ...profile,
                          goals: profile.goals.map((v, j) => (j === i ? Number(e.target.value) : v)),
                        })
                      }
                    />
                  </label>
                ))}
                <p className="muted">Editable example goals, not personalized dietary advice.</p>
                <button>Save profile</button>
              </form>
            </>
          )}
          {!nav.some((n) => n[0] === page) && (
            <button onClick={() => go('dashboard')}>Return to dashboard</button>
          )}
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);