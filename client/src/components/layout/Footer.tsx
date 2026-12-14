import { Link } from 'react-router-dom';
import { Gamepad2 } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-ink-700 mt-16">
      <div className="mx-auto max-w-7xl px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Gamepad2 className="text-accent" size={20} />
            <span className="font-display font-bold text-white">Game<span className="text-accent">ON</span></span>
          </div>
          <p className="text-slate-500 text-xs leading-relaxed">
            A demo gaming marketplace. Games shown are catalogued via public store metadata; purchases grant GameON library entitlements in this demo environment.
          </p>
        </div>
        <div>
          <h4 className="font-semibold text-slate-300 mb-2">Store</h4>
          <ul className="space-y-1.5 text-slate-500">
            <li><Link to="/store" className="hover:text-accent-soft">Browse</Link></li>
            <li><Link to="/discover" className="hover:text-accent-soft">Discover</Link></li>
            <li><Link to="/categories" className="hover:text-accent-soft">Categories</Link></li>
            <li><Link to="/wishlist" className="hover:text-accent-soft">Wishlist</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-slate-300 mb-2">Account</h4>
          <ul className="space-y-1.5 text-slate-500">
            <li><Link to="/library" className="hover:text-accent-soft">My Library</Link></li>
            <li><Link to="/orders" className="hover:text-accent-soft">Orders</Link></li>
            <li><Link to="/settings" className="hover:text-accent-soft">Settings</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-slate-300 mb-2">Community</h4>
          <ul className="space-y-1.5 text-slate-500">
            <li><Link to="/community" className="hover:text-accent-soft">Feed</Link></li>
            <li><Link to="/friends" className="hover:text-accent-soft">Friends</Link></li>
            <li><Link to="/messages" className="hover:text-accent-soft">Messages</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ink-800 py-4 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} GameON — demo project. Not affiliated with Steam or Epic Games.
      </div>
    </footer>
  );
}
