import React, { useState } from 'react';
import TruthGateLogo from './TruthGate_Logo.jpg';
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  IconButton,
  InputAdornment,
  Paper,
  Fade,
  CircularProgress,
  Container,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Login as LoginIcon,
  PersonAdd,
} from '@mui/icons-material';

export default function LoginPage({ onLoginSuccess }) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const API_BASE = 'http://localhost:8005/api';

  const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

    if (!validateEmail(email)) {
      setError('Please enter a valid email');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess('Login successful!');
        localStorage.setItem('token', data.token);
        localStorage.setItem('user_id', data.user_id);
        localStorage.setItem('email', data.email);
        setTimeout(() => {
          onLoginSuccess();
        }, 1000);
      } else {
        setError(data.detail || data.message || 'Invalid credentials');
      }
    } catch (err) {
      setError('Connection error. Please check if backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email || !password || !confirmPassword) {
      setError('Please fill in all fields');
      return;
    }

    if (!validateEmail(email)) {
      setError('Please enter a valid email');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess('Account created successfully! Please login.');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setIsSignup(false);
          setSuccess('');
        }, 1500);
      } else {
        setError(data.detail || data.message || 'Signup failed');
      }
    } catch (err) {
      setError('Connection error. Please check if backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isSignup) {
        handleSignup(e);
      } else {
        handleLogin(e);
      }
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: '#f5f5f7',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        py: 6,
        px: 2,
        overflowY: 'auto',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      }}
    >
      <Container maxWidth="sm">
        <Fade in={true} timeout={600}>
          <Box>
            {/* Logo and Header */}
            <Box sx={{ textAlign: 'center', mb: 5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, mb: 3 }}>
                <Box
                  sx={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 20px rgba(139, 92, 246, 0.25)',
                  }}
                >
                  <Typography sx={{ fontSize: '28px', fontWeight: 700, color: '#fff' }}>
                    T
                  </Typography>
                </Box>
                <Typography 
                  sx={{ 
                    fontSize: { xs: '28px', sm: '36px' },
                    fontWeight: 700,
                    color: '#1d1d1f',
                    letterSpacing: '-0.5px',
                  }}
                >
                  TruthGate
                </Typography>
              </Box>

              <Typography 
                sx={{ 
                  fontSize: { xs: '18px', sm: '20px' },
                  fontWeight: 600,
                  color: '#8b5cf6',
                  mb: 2,
                  letterSpacing: '-0.3px',
                }}
              >
                Battling AI Hallucinations
              </Typography>

              <Typography 
                sx={{ 
                  fontSize: { xs: '14px', sm: '15px' },
                  color: '#86868b',
                  lineHeight: 1.6,
                  maxWidth: '480px',
                  mx: 'auto',
                  fontWeight: 400,
                  px: 2,
                }}
              >
                Advanced AI-powered platform designed to detect, prevent, and eliminate 
                hallucinations in language models. Select your operational domain to begin.
              </Typography>
            </Box>

            {/* Login Card */}
            <Paper
              elevation={0}
              sx={{
                bgcolor: '#fff',
                borderRadius: '16px',
                p: { xs: 3, sm: 4 },
                boxShadow: '0 4px 24px rgba(0, 0, 0, 0.06)',
                border: '1px solid rgba(0, 0, 0, 0.06)',
                mb: 4,
              }}
            >
              {/* Tab Buttons */}
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  mb: 3,
                  bgcolor: '#f5f5f7',
                  borderRadius: '12px',
                  p: 0.5,
                }}
              >
                <Button
                  onClick={() => {
                    setIsSignup(false);
                    setError('');
                    setSuccess('');
                  }}
                  sx={{
                    flex: 1,
                    py: 1.5,
                    bgcolor: !isSignup ? '#fff' : 'transparent',
                    color: !isSignup ? '#1d1d1f' : '#86868b',
                    fontWeight: 600,
                    textTransform: 'none',
                    fontSize: '15px',
                    borderRadius: '10px',
                    boxShadow: !isSignup ? '0 2px 8px rgba(0, 0, 0, 0.08)' : 'none',
                    transition: 'all 0.3s ease',
                    '&:hover': {
                      bgcolor: !isSignup ? '#fff' : 'rgba(0, 0, 0, 0.03)',
                    },
                  }}
                  startIcon={<LoginIcon sx={{ fontSize: 18 }} />}
                >
                  Login
                </Button>
                <Button
                  onClick={() => {
                    setIsSignup(true);
                    setError('');
                    setSuccess('');
                  }}
                  sx={{
                    flex: 1,
                    py: 1.5,
                    bgcolor: isSignup ? '#fff' : 'transparent',
                    color: isSignup ? '#1d1d1f' : '#86868b',
                    fontWeight: 600,
                    textTransform: 'none',
                    fontSize: '15px',
                    borderRadius: '10px',
                    boxShadow: isSignup ? '0 2px 8px rgba(0, 0, 0, 0.08)' : 'none',
                    transition: 'all 0.3s ease',
                    '&:hover': {
                      bgcolor: isSignup ? '#fff' : 'rgba(0, 0, 0, 0.03)',
                    },
                  }}
                  startIcon={<PersonAdd sx={{ fontSize: 18 }} />}
                >
                  Sign Up
                </Button>
              </Box>

              {/* Alerts */}
              {error && (
                <Alert
                  severity="error"
                  sx={{
                    mb: 3,
                    bgcolor: '#fff5f5',
                    color: '#ef4444',
                    border: '1px solid #fecaca',
                    borderRadius: '12px',
                    fontSize: '14px',
                    '& .MuiAlert-icon': { color: '#ef4444' },
                  }}
                >
                  {error}
                </Alert>
              )}

              {success && (
                <Alert
                  severity="success"
                  sx={{
                    mb: 3,
                    bgcolor: '#f0fdf4',
                    color: '#10b981',
                    border: '1px solid #bbf7d0',
                    borderRadius: '12px',
                    fontSize: '14px',
                    '& .MuiAlert-icon': { color: '#10b981' },
                  }}
                >
                  {success}
                </Alert>
              )}

              {/* Form */}
              <Box
                component="form"
                onSubmit={isSignup ? handleSignup : handleLogin}
                sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
              >
                <TextField
                  label="Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyPress={handleKeyPress}
                  fullWidth
                  placeholder="you@example.com"
                  variant="outlined"
                  required
                  disabled={loading}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      bgcolor: '#f5f5f7',
                      color: '#1d1d1f',
                      borderRadius: '12px',
                      fontSize: '15px',
                      fontWeight: 400,
                      '& input.Mui-disabled': {
                        WebkitTextFillColor: '#000000',
                        color: '#000000',
                      },
                      '& textarea.Mui-disabled': {
                        WebkitTextFillColor: '#000000',
                        color: '#000000',
                      },

                      '& fieldset': { borderColor: 'transparent' },
                      '&:hover fieldset': { borderColor: '#8b5cf6' },
                      '&.Mui-focused fieldset': { borderColor: '#8b5cf6', borderWidth: '2px' },
                    },
                    '& .MuiInputLabel-root': {
                      color: '#86868b',
                      fontWeight: 500,
                      fontSize: '15px',
                      '&.Mui-focused': { color: '#8b5cf6' },
                    },
                  }}
                />

                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyPress={handleKeyPress}
                  fullWidth
                  placeholder="Enter your password"
                  variant="outlined"
                  required
                  disabled={loading}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPassword(!showPassword)}
                          edge="end"
                          disabled={loading}
                          sx={{ color: '#86868b' }}
                        >
                          {showPassword ? <VisibilityOff /> : <Visibility />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      bgcolor: '#f5f5f7',
                      color: '#1d1d1f',
                      borderRadius: '12px',
                      fontSize: '15px',
                      fontWeight: 400,
                      '& input.Mui-disabled': {
                        WebkitTextFillColor: '#000000',
                        color: '#000000',
                      },
                      '& textarea.Mui-disabled': {
                        WebkitTextFillColor: '#000000',
                        color: '#000000',
                      },

                      '& fieldset': { borderColor: 'transparent' },
                      '&:hover fieldset': { borderColor: '#8b5cf6' },
                      '&.Mui-focused fieldset': { borderColor: '#8b5cf6', borderWidth: '2px' },
                    },
                    '& .MuiInputLabel-root': {
                      color: '#86868b',
                      fontWeight: 500,
                      fontSize: '15px',
                      '&.Mui-focused': { color: '#8b5cf6' },
                    },
                  }}
                />

                {isSignup && (
                  <TextField
                    label="Confirm Password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onKeyPress={handleKeyPress}
                    fullWidth
                    placeholder="Confirm your password"
                    variant="outlined"
                    required
                    disabled={loading}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        bgcolor: '#f5f5f7',
                        color: '#1d1d1f',
                        borderRadius: '12px',
                        fontSize: '15px',
                        '& input.Mui-disabled': {
                          WebkitTextFillColor: '#000000',
                          color: '#000000',
                        },
                        '& textarea.Mui-disabled': {
                          WebkitTextFillColor: '#000000',
                          color: '#000000',
                        },

                        fontWeight: 400,
                        '& fieldset': { borderColor: 'transparent' },
                        '&:hover fieldset': { borderColor: '#8b5cf6' },
                        '&.Mui-focused fieldset': { borderColor: '#8b5cf6', borderWidth: '2px' },
                      },
                      '& .MuiInputLabel-root': {
                        color: '#86868b',
                        fontWeight: 500,
                        fontSize: '15px',
                        '&.Mui-focused': { color: '#8b5cf6' },
                      },
                    }}
                  />
                )}

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading}
                  sx={{
                    mt: 1,
                    py: 1.75,
                    fontWeight: 600,
                    fontSize: '15px',
                    textTransform: 'none',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
                    letterSpacing: '-0.2px',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                      transform: 'translateY(-1px)',
                      boxShadow: '0 6px 16px rgba(139, 92, 246, 0.3)',
                    },
                    '&.Mui-disabled': {
                      background: '#d1d5db',
                      color: '#9ca3af',
                    },
                  }}
                  startIcon={loading ? <CircularProgress size={18} sx={{ color: '#fff' }} /> : isSignup ? <PersonAdd /> : <LoginIcon />}
                >
                  {loading ? 'Processing...' : isSignup ? 'Create Account' : 'Sign In'}
                </Button>
              </Box>

              {/* Footer */}
              <Box sx={{ mt: 3, pt: 3, borderTop: '1px solid #f5f5f7', textAlign: 'center' }}>
                <Typography 
                  variant="body2" 
                  sx={{ 
                    color: '#86868b', 
                    fontSize: '13px',
                    fontWeight: 400,
                  }}
                >
                  By continuing, you agree to our Terms & Privacy Policy
                </Typography>
              </Box>
            </Paper>

            {/* Bottom Logo */}
            <Box sx={{ textAlign: 'center', mb: 3 }}>
              <Box
                component="img"
                src={TruthGateLogo}
                alt="TrutheGate Icon"
                sx={{
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.1)',
                  border: '3px solid #fff',
                }}
              />
            </Box>

            {/* Copyright */}
            <Typography 
              sx={{ 
                textAlign: 'center',
                fontSize: '13px',
                color: '#86868b',
                fontWeight: 400,
                pb: 3,
              }}
            >
              © 2025 TruthGate AI. Ensuring accuracy, reliability, and trust.
            </Typography>
          </Box>
        </Fade>
      </Container>
    </Box>
  );
}