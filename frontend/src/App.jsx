import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { Globe, LayoutDashboard, BarChart2, Zap, Settings, LogOut, PackageSearch, Database, Activity, HeartPulse, Wheat, ChevronDown, CheckCircle2, LogIn, UserPlus, XCircle, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import './index.css';

// Pages
import Dashboard from './pages/Dashboard';
import AllocationMap from './pages/AllocationMap';
import AIInsights from './pages/AIInsights';
import SimulationLab from './pages/SimulationLab';
import Analytics from './pages/Analytics';
import DataHub from './pages/DataHub';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('equiflow_token')));
  const [authMode, setAuthMode] = useState('login');
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authPopup, setAuthPopup] = useState(null);
  const [userRole, setUserRole] = useState(() => localStorage.getItem('equiflow_role') || 'User');
  
  // App-Wide Domain State
  const [globalDomain, setGlobalDomain] = useState(() => localStorage.getItem("equiflow_global_domain") || "DISASTER");

  useEffect(() => {
    localStorage.setItem("equiflow_global_domain", globalDomain);
  }, [globalDomain]);

  useEffect(() => {
    const token = localStorage.getItem('equiflow_token');
    if (token) {
      axios.defaults.headers.common.Authorization = `Bearer ${token}`;
    } else {
      delete axios.defaults.headers.common.Authorization;
    }
  }, []);

  useEffect(() => {
    if (!authPopup) return;
    const timer = setTimeout(() => setAuthPopup(null), 2600);
    return () => clearTimeout(timer);
  }, [authPopup]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();

    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setAuthPopup({ type: 'error', message: 'Username and password are required.' });
      return;
    }

    if (authMode === 'signup') {
      if (password !== confirmPassword) {
        setAuthPopup({ type: 'error', message: 'Passwords do not match.' });
        return;
      }
      if (password.length < 6) {
        setAuthPopup({ type: 'error', message: 'Password must be at least 6 characters.' });
        return;
      }
    }

    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const res = await axios.post('/api/auth/login', {
          username: cleanUsername,
          password,
        });
        localStorage.setItem('equiflow_token', res.data.access_token);
        localStorage.setItem('equiflow_role', res.data.role);
        axios.defaults.headers.common.Authorization = `Bearer ${res.data.access_token}`;
        setUserRole(res.data.role || 'User');
        setAuthPopup({ type: 'success', message: 'Login successful. Welcome to EquiFlow.' });
        setIsAuthenticated(true);
      } else {
        const res = await axios.post('/api/auth/signup', {
          username: cleanUsername,
          password,
          role: 'User',
        });
        setAuthPopup({ type: 'success', message: res.data.message || 'Signup successful. Please login.' });
        setAuthMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (error) {
      const status = error?.response?.status;
      const apiDetail = error?.response?.data?.detail;

      if (status === 404) {
        setAuthPopup({ type: 'error', message: 'User does not exist. Please sign up first.' });
      } else if (status === 401) {
        setAuthPopup({ type: 'error', message: 'Wrong credentials. Please check your password.' });
      } else if (status === 409) {
        setAuthPopup({ type: 'error', message: 'User already exists. Please login instead.' });
      } else {
        setAuthPopup({ type: 'error', message: apiDetail || 'Authentication failed. Please try again.' });
      }
    } finally {
      setAuthLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="app-container login-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <AnimatePresence>
          {authPopup && (
            <motion.div
              className={`auth-popup ${authPopup.type === 'error' ? 'error' : 'success'}`}
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.2 }}
            >
              {authPopup.type === 'error' ? <XCircle size={16} /> : <CheckCircle size={16} />}
              <span>{authPopup.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div 
          className="glass-panel login-card" 
          style={{ width: '460px', padding: '40px' }}
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
             <Globe color="#06b6d4" size={64} className="pulse-anim" />
          </div>
          <h1 className="title" style={{ textAlign: 'center', fontSize: '2.5rem' }}>EquiFlow AI</h1>
          <p className="subtitle" style={{ textAlign: 'center', margin: '0 0 24px' }}>Omni-Domain Allocation Control Center</p>

          <div className="auth-mode-switch">
            <button
              type="button"
              className={`auth-mode-btn ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('login');
                setAuthPopup(null);
              }}
            >
              <LogIn size={16} /> Login
            </button>
            <button
              type="button"
              className={`auth-mode-btn ${authMode === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('signup');
                setAuthPopup(null);
              }}
            >
              <UserPlus size={16} /> Signup
            </button>
          </div>
          
          <form onSubmit={handleAuthSubmit}>
            <div className="input-group">
              <label className="input-label">Username</label>
              <input
                className="glass-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                required
              />
            </div>
            <div className="input-group">
              <label className="input-label">Password</label>
              <input
                className="glass-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </div>

            {authMode === 'signup' && (
              <div className="input-group">
                <label className="input-label">Confirm Password</label>
                <input
                  className="glass-input"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  required
                />
              </div>
            )}

            <motion.button 
              className="glow-btn" 
              style={{ width: '100%', marginTop: '1rem' }} 
              type="submit"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={authLoading}
            >
              {authLoading ? 'Processing...' : authMode === 'login' ? 'Login to Dashboard' : 'Create Account'}
            </motion.button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <AppContent
        globalDomain={globalDomain}
        setGlobalDomain={setGlobalDomain}
        setIsAuthenticated={setIsAuthenticated}
        userRole={userRole}
      />
    </BrowserRouter>
  );
}

function AppContent({ globalDomain, setGlobalDomain, setIsAuthenticated, userRole }) {
  const location = useLocation();
  const [isDomainOpen, setIsDomainOpen] = useState(false);
  const domainDropdownRef = useRef(null);
  const [domainSyncMessage, setDomainSyncMessage] = useState('Live data synchronized');

  const domainMeta = {
    DISASTER: {
      title: 'Disaster Management',
      description: 'Relief and rescue operations',
      icon: <Activity size={16} />,
      accent: '#06b6d4'
    },
    HEALTHCARE: {
      title: 'Healthcare Systems',
      description: 'Hospitals and medical response',
      icon: <HeartPulse size={16} />,
      accent: '#10b981'
    },
    FOOD: {
      title: 'Food Distribution',
      description: 'Supply chain and rationing',
      icon: <Wheat size={16} />,
      accent: '#f59e0b'
    }
  };

  const domainOptions = ['DISASTER', 'HEALTHCARE', 'FOOD'];
  const activeDomain = domainMeta[globalDomain] || domainMeta.DISASTER;

  useEffect(() => {
    const syncDomainData = async () => {
      const token = localStorage.getItem('equiflow_token');
      const role = (localStorage.getItem('equiflow_role') || userRole || 'User').trim();
      const canMutateData = token && (role === 'Admin' || role === 'Analyst');

      if (!canMutateData) {
        setDomainSyncMessage('Read-only mode: analytics data loaded without retraining');
        return;
      }

      try {
        const savedSource = localStorage.getItem(`equiflow_source_${globalDomain}`);
        const payload = { domain: globalDomain };
        if (savedSource) {
          payload.source = savedSource;
        }

        const response = await axios.post('/api/data/switch-api', payload);
        if (response?.data?.source) {
          localStorage.setItem(`equiflow_source_${globalDomain}`, response.data.source);
          setDomainSyncMessage(`Live data: ${response.data.source_meta?.name || response.data.source}`);
        } else {
          setDomainSyncMessage('Live data synchronized');
        }
      } catch (error) {
        if (error?.response?.status === 401) {
          localStorage.removeItem('equiflow_token');
          localStorage.removeItem('equiflow_role');
          delete axios.defaults.headers.common.Authorization;
          setDomainSyncMessage('Session expired. Please login again.');
          setIsAuthenticated(false);
        } else if (error?.response?.status === 403) {
          setDomainSyncMessage('Read-only mode: insufficient role for retraining');
        } else {
          setDomainSyncMessage('Domain data sync failed');
        }
      }
    };

    syncDomainData();
  }, [globalDomain, userRole, setIsAuthenticated]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (domainDropdownRef.current && !domainDropdownRef.current.contains(event.target)) {
        setIsDomainOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
      <div className="app-container">
        {/* Sidebar Navigation */}
        <motion.div 
          className="sidebar"
          initial={{ x: -300 }}
          animate={{ x: 0 }}
          transition={{ type: "spring", stiffness: 100, damping: 20 }}
          style={{width: '280px'}}
        >
          <div className="sidebar-header" style={{fontSize: '1.4rem'}}>
            <Globe color="#06b6d4" size={32} />
            EquiFlow Omni
          </div>

          <div className="sidebar-vision">
            <div className="vision-rings" />
            <div className="vision-grid" />
            <div className="vision-content">
              <p className="vision-title">Live Command Vision</p>
              <p className="vision-subtitle">Real-time strategic allocation intelligence</p>
            </div>
          </div>
          
          {/* Domain Switcher */}
          <div className="domain-switcher">
            <p className="domain-switcher-label">Active Operational Domain</p>
            <div className="domain-dropdown" ref={domainDropdownRef}>
              <button
                type="button"
                className="domain-trigger"
                onClick={() => setIsDomainOpen((prev) => !prev)}
              >
                <div className="domain-trigger-main">
                  <span className="domain-trigger-icon" style={{ color: activeDomain.accent }}>
                    {activeDomain.icon}
                  </span>
                  <div>
                    <p className="domain-trigger-title">{activeDomain.title}</p>
                    <p className="domain-trigger-desc">{activeDomain.description}</p>
                  </div>
                </div>
                <ChevronDown
                  size={18}
                  className={`domain-chevron ${isDomainOpen ? 'open' : ''}`}
                />
              </button>

              <AnimatePresence>
                {isDomainOpen && (
                  <motion.div
                    className="domain-menu"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                  >
                    {domainOptions.map((domainKey) => {
                      const option = domainMeta[domainKey];
                      const isActive = globalDomain === domainKey;
                      return (
                        <button
                          key={domainKey}
                          type="button"
                          className={`domain-option ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            setGlobalDomain(domainKey);
                            setIsDomainOpen(false);
                          }}
                        >
                          <span className="domain-option-icon" style={{ color: option.accent }}>
                            {option.icon}
                          </span>
                          <div className="domain-option-text">
                            <span className="domain-option-title">{option.title}</span>
                            <span className="domain-option-desc">{option.description}</span>
                          </div>
                          {isActive ? <CheckCircle2 size={16} color={option.accent} /> : null}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="nav-stack" style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
            <NavLink to="/" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <LayoutDashboard size={20} /> Dashboard
            </NavLink>
            <NavLink to="/data-hub" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <Database size={20} /> Data Hub
            </NavLink>
            <NavLink to="/allocation" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <PackageSearch size={20} /> Allocation Panel
            </NavLink>
            <NavLink to="/ai-insights" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <Zap size={20} /> XAI Engine
            </NavLink>
            <NavLink to="/simulation" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <Settings size={20} /> Simulation Lab
            </NavLink>
            <NavLink to="/analytics" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
              <BarChart2 size={20} /> Analytics
            </NavLink>
          </div>

          <div className="nav-status-card">
            <div className="nav-status-dot" />
            <p>
              {domainSyncMessage}<br/><strong>Status: Active ({userRole})</strong>
            </p>
          </div>

          <button
            className="nav-link"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', marginTop: '10px' }}
            onClick={() => {
              localStorage.removeItem('equiflow_token');
              localStorage.removeItem('equiflow_role');
              delete axios.defaults.headers.common.Authorization;
              setIsAuthenticated(false);
            }}
          >
            <LogOut size={20} /> Terminate Session
          </button>
        </motion.div>

        {/* Main Content Area */}
        <div className="main-content">
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route path="/" element={<PageWrapper><Dashboard domain={globalDomain} /></PageWrapper>} />
              <Route path="/data-hub" element={<PageWrapper><DataHub domain={globalDomain} /></PageWrapper>} />
              <Route path="/allocation" element={<PageWrapper><AllocationMap domain={globalDomain} /></PageWrapper>} />
              <Route path="/ai-insights" element={<PageWrapper><AIInsights domain={globalDomain} /></PageWrapper>} />
              <Route path="/simulation" element={<PageWrapper><SimulationLab domain={globalDomain} /></PageWrapper>} />
              <Route path="/analytics" element={<PageWrapper><Analytics domain={globalDomain} /></PageWrapper>} />
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </AnimatePresence>
        </div>
      </div>
  );
}

function PageWrapper({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.4 }}
    >
      {children}
    </motion.div>
  );
}

export default App;
