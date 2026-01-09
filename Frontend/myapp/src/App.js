import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import LoginPage from './Components/Login';
import LandingPage from './Components/Landing';
import ChatApp from './Components/Chatbot';
import MetricsPage from './Components/Metrics';
import SimulationPage from './Components/SimulationJS';

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
  },
});

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
  };

  return (
    <ThemeProvider theme={darkTheme}>
      <CssBaseline />
      <Router>
        <Routes>
          <Route 
            path="/login" 
            element={
              isLoggedIn ? 
              <Navigate to="/landing" replace /> : 
              <LoginPage onLoginSuccess={handleLoginSuccess} />
            } 
          />
          <Route 
            path="/landing" 
            element={
              isLoggedIn ? 
              <LandingPage /> : 
              <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/chatbot" 
            element={
              isLoggedIn ? 
              <ChatApp /> : 
              <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/metrics" 
            element={
              isLoggedIn ? 
              <MetricsPage /> : 
              <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/simulation" 
            element={
              isLoggedIn ? 
              <SimulationPage /> : 
              <Navigate to="/login" replace />
            } 
          />
          <Route path="/" element={<Navigate to="/login" replace />} />
        </Routes>
      </Router>
    </ThemeProvider>
  );
}

export default App;