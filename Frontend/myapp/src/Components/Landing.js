import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import {
  Box,
  Container,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Fade,
  Chip
} from '@mui/material';
import {
  Chat as ChatIcon,
  Assessment as AssessmentIcon,
  CompareArrows as CompareArrowsIcon,
  Business as BusinessIcon,
  Factory as FactoryIcon,
  LocalHospital as LocalHospitalIcon,
  TrendingUp as TrendingUpIcon,
  Security as SecurityIcon,
  Speed as SpeedIcon
} from '@mui/icons-material';

// Import your domain images
import BFSIImage from './TruthGate_Logo.jpg'; // Add your images here
import ManufacturingImage from './TruthGate_Logo.jpg';
import HealthcareImage from './TruthGate_Logo.jpg';

export default function LandingPage() {
  const [selectedDomain, setSelectedDomain] = useState('');
  const navigate = useNavigate();

  // Load domain from localStorage on mount
  useEffect(() => {
    const savedDomain = localStorage.getItem('selected_domain');
    if (savedDomain) {
      setSelectedDomain(savedDomain);
    }
  }, []);

  const domains = [
    { 
      value: 'bf', 
      label: 'Banking and Financial Services',
      fullLabel: 'Banking, Financial Services',
      icon: <BusinessIcon />,
      tagline: 'FINANCIAL INTEGRITY, VERIFIED REALITY',
      description: 'Grounds AI responses in financial facts, enhancing customer trust and compliance in banking and finance. Ensures all generated advice adheres to strict regulatory standards.',
      image: BFSIImage,
      color: '#3b82f6'
    },
    { 
      value: 'mf', 
      label: 'Manufacturing',
      fullLabel: 'Manufacturing',
      icon: <FactoryIcon />,
      tagline: 'OPERATIONAL EXCELLENCE, VERIFIED INSIGHTS',
      description: 'Provides managers with a dynamic dashboard showing machinery health, reports, and insights based on verified data to prevent costly downtime and errors.',
      image: ManufacturingImage,
      color: '#10b981'
    },
    { 
      value: 'hc', 
      label: 'Health Care',
      fullLabel: 'Healthcare',
      icon: <LocalHospitalIcon />,
      tagline: 'DIAGNOSTIC PRECISION, VERIFIED CARE',
      description: 'Grounds AI responses in medical facts, enhancing patient trust and improving diagnostic accuracy. Validates outputs against peer-reviewed medical journals and protocols.',
      image: HealthcareImage,
      color: '#f59e0b'
    }
  ];

  const handleDomainSelect = (domainValue) => {
    setSelectedDomain(domainValue);
    localStorage.setItem('selected_domain', domainValue);
  };

  const handleNavigate = (path) => {
    if (!selectedDomain) {
      alert('Please select a domain first');
      return;
    }
    navigate(path, { state: { domain: selectedDomain } });
  };

  const features = [
  {
    icon: <ChatIcon sx={{ fontSize: 32 }} />,
    title: 'Experiment TruthGate',
    description: 'Intelligent conversational AI trained on domain-specific knowledge',
    action: () => handleNavigate('/chatbot'),  // Changed from '/chat' to '/chatbot'
    buttonText: 'Experiment TruthGate',
    color: '#8b5cf6'
  },
  {
    icon: <CompareArrowsIcon sx={{ fontSize: 32 }} />,
    title: 'TruthGate Metric Store',
    description: 'Compare LLM performance with comprehensive evaluation metrics',
    action: () => handleNavigate('/metrics'),  // This is already correct
    buttonText: 'TruthGate Metric Store',
    color: '#3b82f6'
  },
  {
    icon: <AssessmentIcon sx={{ fontSize: 32 }} />,
    title: 'Compare',
    description: 'Track performance metrics and gain insights from AI interactions',
    action: () => handleNavigate('/simulation'),  // This is already correct
    buttonText: 'Compare',
    color: '#10b981'
  }
];

  const selectedDomainData = domains.find(d => d.value === selectedDomain);

  return (
    <Box 
      sx={{ 
        minHeight: '100vh',
        bgcolor: '#f5f5f7',
        overflowX: 'hidden'
      }}
    >
      {/* Header Section */}
      

      {/* Hero Section */}
      <Container maxWidth="lg" sx={{ py: 8 }}>
        <Box sx={{ textAlign: 'center', mb: 6 }}>
          <Typography
            sx={{
              fontSize: { xs: '36px', md: '48px' },
              fontWeight: 700,
              color: '#1d1d1f',
              letterSpacing: '-1px',
              mb: 2
            }}
          >
            TruthGate
          </Typography>

          <Typography
            sx={{
              fontSize: { xs: '18px', md: '22px' },
              fontWeight: 600,
              color: '#8b5cf6',
              mb: 3,
              letterSpacing: '-0.3px'
            }}
          >
            Battling AI Hallucinations
          </Typography>

          <Typography
            sx={{
              fontSize: { xs: '15px', md: '16px' },
              color: '#86868b',
              lineHeight: 1.6,
              maxWidth: '700px',
              mx: 'auto',
              mb: 6
            }}
          >
            Advanced AI-powered platform designed to detect, prevent, and eliminate hallucinations 
            in language models. Select your operational domain to begin.
          </Typography>
        </Box>

        {/* Domain Selection Cards */}
        <Typography
          sx={{
            textAlign: 'center',
            fontSize: '13px',
            fontWeight: 600,
            color: '#86868b',
            textTransform: 'uppercase',
            letterSpacing: '1px',
            mb: 4
          }}
        >
          Select Your Domain
        </Typography>

        <Grid container spacing={3} sx={{ mb: 8 }}>
          {domains.map((domain, index) => (
            <Grid item xs={12} md={4} key={index} height={350} width={350}>
              <Fade in={true} timeout={800 + index * 200}>
                <Card
                  onClick={() => handleDomainSelect(domain.value)}
                  sx={{
                    height: '100%',
                    bgcolor: '#fff',
                    border: selectedDomain === domain.value 
                      ? `2px solid ${domain.color}` 
                      : '1px solid #e5e7eb',
                    borderRadius: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease',
                    boxShadow: selectedDomain === domain.value
                      ? `0 8px 24px ${domain.color}30`
                      : '0 2px 8px rgba(0, 0, 0, 0.04)',
                    '&:hover': {
                      transform: 'translateY(-4px)',
                      boxShadow: `0 12px 32px ${domain.color}25`,
                      borderColor: domain.color
                    }
                  }}
                >
                  <CardContent sx={{ p: 3 }}>
                    {/* Icon */}
                    <Box
                      sx={{
                        width: 56,
                        height: 56,
                        borderRadius: '12px',
                        background: `linear-gradient(135deg, ${domain.color}15 0%, ${domain.color}08 100%)`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: domain.color,
                        mb: 3
                      }}
                    >
                      {React.cloneElement(domain.icon, { sx: { fontSize: 28 } })}
                    </Box>

                    {/* Title */}
                    <Typography
                      sx={{
                        fontSize: '20px',
                        fontWeight: 700,
                        color: '#1d1d1f',
                        mb: 1,
                        letterSpacing: '-0.3px'
                      }}
                    >
                      {domain.label}
                    </Typography>

                    {/* Tagline */}
                    <Typography
                      sx={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: domain.color,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        mb: 2
                      }}
                    >
                      {domain.tagline}
                    </Typography>

                    {/* Description */}
                    <Typography
                      sx={{
                        fontSize: '14px',
                        color: '#86868b',
                        lineHeight: 1.6,
                        mb: 2
                      }}
                    >
                      {domain.description}
                    </Typography>

                    {/* Select Button */}
                    <Button
                      fullWidth
                      sx={{
                        py: 1.5,
                        borderRadius: '10px',
                        textTransform: 'none',
                        fontSize: '14px',
                        fontWeight: 600,
                        bgcolor: selectedDomain === domain.value ? domain.color : '#f5f5f7',
                        color: selectedDomain === domain.value ? '#fff' : '#1d1d1f',
                        border: 'none',
                        '&:hover': {
                          bgcolor: selectedDomain === domain.value ? domain.color : '#e5e7eb'
                        }
                      }}
                    >
                      {selectedDomain === domain.value ? 'Selected' : 'Select Domain'}
                    </Button>
                  </CardContent>
                </Card>
              </Fade>
            </Grid>
          ))}
        </Grid>

        {/* Selected Domain Banner with Image */}
        {selectedDomain && selectedDomainData && (
          <Fade in={true} timeout={600}>
            <Box
              sx={{
                mb: 8,
                borderRadius: '20px',
                overflow: 'hidden',
                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
                border: '1px solid #e5e7eb',
                position: 'relative',
                height: '300px'
              }}
            >
              {/* Background Image */}
              <Box
                sx={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundImage: `url(${selectedDomainData.image})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  '&::after': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: `linear-gradient(135deg, ${selectedDomainData.color}CC 0%, ${selectedDomainData.color}99 100%)`
                  }
                }}
              />

              {/* Content Overlay */}
              <Box
                sx={{
                  position: 'relative',
                  zIndex: 1,
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  px: 6
                }}
              >
                <Box>
                  <Chip
                    label="ACTIVE DOMAIN"
                    sx={{
                      mb: 2,
                      bgcolor: 'rgba(255, 255, 255, 0.2)',
                      color: '#fff',
                      fontWeight: 600,
                      fontSize: '11px',
                      backdropFilter: 'blur(10px)'
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: '36px',
                      fontWeight: 700,
                      color: '#fff',
                      mb: 1,
                      letterSpacing: '-1px'
                    }}
                  >
                    {selectedDomainData.fullLabel}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '16px',
                      color: 'rgba(255, 255, 255, 0.95)',
                      maxWidth: '600px',
                      lineHeight: 1.6
                    }}
                  >
                    {selectedDomainData.description}
                  </Typography>
                </Box>
              </Box>
            </Box>
          </Fade>
        )}
      </Container>

      {/* AI Capabilities Section */}
      <Box sx={{ bgcolor: '#fff', py: 8, borderTop: '1px solid #e5e7eb' }}>
        <Container maxWidth="lg">
          <Typography
            sx={{
              textAlign: 'center',
              fontSize: '32px',
              fontWeight: 700,
              color: '#1d1d1f',
              mb: 2,
              letterSpacing: '-0.5px'
            }}
          >
            AI Capabilities
          </Typography>

          <Typography
            sx={{
              textAlign: 'center',
              fontSize: '16px',
              color: '#86868b',
              mb: 6,
              maxWidth: '600px',
              mx: 'auto'
            }}
          >
            Comprehensive suite of AI tools for your business
          </Typography>

          <Grid container spacing={3}>
            {features.map((feature, index) => (
              <Grid item xs={12} md={4} key={index} width={350}>
                <Fade in={true} timeout={1000 + index * 200}>
                  <Card
                    sx={{
                      height: '100%',
                      bgcolor: '#f5f5f7',
                      border: '1px solid #e5e7eb',
                      borderRadius: '16px',
                      transition: 'all 0.3s ease',
                      cursor: 'pointer',
                      '&:hover': {
                        transform: 'translateY(-4px)',
                        boxShadow: `0 12px 32px ${feature.color}20`,
                        borderColor: feature.color
                      }
                    }}
                  >
                    <CardContent sx={{ p: 4 }}>
                      {/* Icon */}
                      <Box
                        sx={{
                          width: 56,
                          height: 56,
                          borderRadius: '12px',
                          background: `linear-gradient(135deg, ${feature.color}15 0%, ${feature.color}08 100%)`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: feature.color,
                          mb: 3
                        }}
                      >
                        {feature.icon}
                      </Box>

                      {/* Title */}
                      <Typography
                        sx={{
                          fontSize: '20px',
                          fontWeight: 600,
                          color: '#1d1d1f',
                          mb: 2,
                          letterSpacing: '-0.3px'
                        }}
                      >
                        {feature.title}
                      </Typography>

                      {/* Description */}
                      <Typography
                        sx={{
                          fontSize: '14px',
                          color: '#86868b',
                          lineHeight: 1.6,
                          mb: 3
                        }}
                      >
                        {feature.description}
                      </Typography>

                      {/* Button */}
                      <Button
                        fullWidth
                        onClick={feature.action}
                        disabled={!selectedDomain}
                        sx={{
                          py: 1.5,
                          borderRadius: '10px',
                          textTransform: 'none',
                          fontSize: '14px',
                          fontWeight: 600,
                          bgcolor: selectedDomain ? feature.color : '#e5e7eb',
                          color: selectedDomain ? '#fff' : '#9ca3af',
                          border: 'none',
                          '&:hover': {
                            bgcolor: selectedDomain ? feature.color : '#e5e7eb',
                            transform: selectedDomain ? 'scale(1.02)' : 'none'
                          },
                          '&:disabled': {
                            bgcolor: '#e5e7eb',
                            color: '#9ca3af'
                          }
                        }}
                      >
                        {feature.buttonText}
                      </Button>
                    </CardContent>
                  </Card>
                </Fade>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>


      {/* Footer */}
      <Box
        sx={{
          borderTop: '1px solid #e5e7eb',
          bgcolor: '#fff',
          py: 4
        }}
      >
        <Container maxWidth="lg">
          <Typography
            sx={{
              fontSize: '13px',
              color: '#86868b',
              textAlign: 'center'
            }}
          >
            © 2025 TruthGate AI. Ensuring accuracy, reliability, and trust.
          </Typography>
        </Container>
      </Box>
    </Box>
  );
}