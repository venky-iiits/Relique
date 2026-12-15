import { NotificationProvider } from './context/NotificationContext';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { MainLayout } from './layouts/MainLayout';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { BrowsePage } from './pages/BrowsePage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { AuctionsPage } from './pages/AuctionsPage';
import { AuctionRoomPage } from './pages/AuctionRoomPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ProfilePage } from './pages/ProfilePage';
import { WatchlistPage } from './pages/WatchlistPage';
import { SellerDashboardPage } from './pages/SellerDashboardPage';
import { SellerSubmitPage } from './pages/SellerSubmitPage';
import { ExpertAssignmentsPage } from './pages/ExpertAssignmentsPage';
import { OrdersPage } from './pages/OrdersPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <NotificationProvider>
          <Routes>
            <Route element={<MainLayout />}>
              <Route index element={<HomePage />} />
              <Route path="browse" element={<BrowsePage />} />
              <Route path="listings/:id" element={<ListingDetailPage />} />
              <Route path="auctions" element={<AuctionsPage />} />
              <Route path="auctions/:id" element={<AuctionRoomPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="watchlist" element={<ProtectedRoute roles={['buyer', 'seller', 'admin']}><WatchlistPage /></ProtectedRoute>} />
              <Route path="seller/dashboard" element={<ProtectedRoute roles={['seller', 'admin']}><SellerDashboardPage /></ProtectedRoute>} />
              <Route path="seller/edit/:id" element={<ProtectedRoute roles={['seller']}><SellerSubmitPage /></ProtectedRoute>} />
              <Route path="seller/submit" element={<ProtectedRoute roles={['seller', 'admin']}><SellerSubmitPage /></ProtectedRoute>} />
              <Route path="expert/assignments" element={<ProtectedRoute roles={['expert', 'admin']}><ExpertAssignmentsPage /></ProtectedRoute>} />
              <Route path="orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
              <Route path="notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
              <Route path="admin" element={<ProtectedRoute roles={['admin']}><AdminDashboardPage /></ProtectedRoute>} />
              <Route path="*" element={<div className="p-16 text-center">
                <h1 className="mb-4 font-serif text-3xl">Page not found</h1>
                <Link className="underline" to="/">Return home</Link>
              </div>} />
            </Route>
          </Routes>
          </NotificationProvider>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
