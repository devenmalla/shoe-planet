import { Link, NavLink, Outlet } from 'react-router'
import { ShoppingBag } from 'lucide-react'

const navLink =
  'text-sm font-medium hover:text-accent aria-[current=page]:underline underline-offset-4'

export default function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="text-xl font-extrabold uppercase tracking-tight">
            Shoe Planet
          </Link>
          <nav className="flex items-center gap-6">
            <NavLink to="/" end className={navLink}>Shop</NavLink>
            <a href="#visit" className={navLink}>Visit</a>
            <Link to="/cart" aria-label="Cart" className="hover:text-accent">
              <ShoppingBag size={20} strokeWidth={1.75} />
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer id="visit" className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm sm:grid-cols-3">
          <div>
            <p className="font-semibold">Shoe Planet</p>
            <p className="mt-1 text-muted">
              M.P. Road, Bata Charali<br />Dimapur, Nagaland 797112
            </p>
          </div>
          <div>
            <p className="font-semibold">Contact</p>
            <p className="mt-1 font-mono text-muted">
              <a href="tel:+919366932310" className="hover:text-accent">+91 93669 32310</a>
            </p>
            <a
              href="https://www.google.com/maps/place/Shoe+Planet/@25.9088675,93.7266153,17z"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block underline underline-offset-4 hover:text-accent"
            >
              Open in Google Maps
            </a>
          </div>
          <div>
            <p className="font-semibold">We deliver to</p>
            <p className="mt-1 text-muted">Dimapur, Chumoukedima, Kohima</p>
          </div>
        </div>
      </footer>
    </div>
  )
}