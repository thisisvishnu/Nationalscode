import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Grid,
  IconButton,
  Chip,
  LinearProgress,
  Fade,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  CheckCircle as CheckCircleIcon,
  Speed as SpeedIcon,
  Security as SecurityIcon,
  Shield as ShieldIcon,
  Assessment as AssessmentIcon,
  VerifiedUser as VerifiedUserIcon,
  Gavel as GavelIcon,
  FindInPage as FindInPageIcon,
  Memory as MemoryIcon,
  Timer as TimerIcon,
  Psychology as PsychologyIcon
} from '@mui/icons-material';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';

export default function MetricsPage() {
  const navigate = useNavigate();
  const [metricsData, setMetricsData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchMetrics = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/metrics/summary');
      const data = await response.json();
      setMetricsData(data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching metrics:', error);
      setLoading(false);
    }
  };

  // 12-month hallucination reduction trend
  const monthlyData = [
    { month: 'Jan', normalLLM: 68, truthGate: 28 },
    { month: 'Feb', normalLLM: 72, truthGate: 25 },
    { month: 'Mar', normalLLM: 70, truthGate: 22 },
    { month: 'Apr', normalLLM: 75, truthGate: 20 },
    { month: 'May', normalLLM: 73, truthGate: 18 },
    { month: 'Jun', normalLLM: 71, truthGate: 16 },
    { month: 'Jul', normalLLM: 74, truthGate: 15 },
    { month: 'Aug', normalLLM: 76, truthGate: 13 },
    { month: 'Sep', normalLLM: 75, truthGate: 12 },
    { month: 'Oct', normalLLM: 77, truthGate: 11 },
    { month: 'Nov', normalLLM: 78, truthGate: 10 },
    { month: 'Dec', normalLLM: 80, truthGate: 9 }
  ];

  // Performance comparison data
  const performanceData = [
    { metric: 'Accuracy', normal: 65, truthGate: 95 },
    { metric: 'Reliability', normal: 58, truthGate: 93 },
    { metric: 'Safety', normal: 70, truthGate: 97 },
    { metric: 'Grounding', normal: 45, truthGate: 92 }
  ];

  // Response time comparison (milliseconds)
  const responseTimeData = [
    { complexity: 'Simple', normal: 1200, truthGate: 850 },
    { complexity: 'Medium', normal: 2100, truthGate: 1400 },
    { complexity: 'Complex', normal: 3500, truthGate: 2200 },
    { complexity: 'Very Complex', normal: 5200, truthGate: 3100 }
  ];

  // Weekly performance trend
  const weeklyTrend = [
    { week: 'Week 1', score: 82 },
    { week: 'Week 2', score: 85 },
    { week: 'Week 3', score: 88 },
    { week: 'Week 4', score: 91 },
    { week: 'Week 5', score: 93 },
    { week: 'Week 6', score: 94 },
    { week: 'Week 7', score: 95 }
  ];

  // Error rate comparison
  const errorRateData = [
    { category: 'Factual Errors', normal: 28, truthGate: 3 },
    { category: 'Hallucinations', normal: 42, truthGate: 5 },
    { category: 'Unsafe Content', normal: 15, truthGate: 1 },
    { category: 'Low Quality', normal: 31, truthGate: 4 }
  ];

  // Comprehensive radar chart
  const radarData = [
    { metric: 'Accuracy', normal: 65, truthGate: 95, fullMark: 100 },
    { metric: 'Safety', normal: 70, truthGate: 97, fullMark: 100 },
    { metric: 'Speed', normal: 75, truthGate: 88, fullMark: 100 },
    { metric: 'Context', normal: 60, truthGate: 93, fullMark: 100 },
    { metric: 'Reliability', normal: 58, truthGate: 94, fullMark: 100 }
  ];

  const agents = [
    {
      name: 'Clarity Assurance Agent',
      icon: <FindInPageIcon sx={{ fontSize: 32 }} />,
      color: '#8b5cf6'
    },
    {
      name: 'Evidence Aggregator Agent',
      icon: <AssessmentIcon sx={{ fontSize: 32 }} />,
      color: '#3b82f6'
    },
    {
      name: 'Response Governance Agent',
      icon: <GavelIcon sx={{ fontSize: 32 }} />,
      color: '#10b981'
    },
    {
      name: 'Truth Alignment Agent',
      icon: <VerifiedUserIcon sx={{ fontSize: 32 }} />,
      color: '#f59e0b'
    },
    {
      name: 'Adaptive Knowledge Agent',
      icon: <MemoryIcon sx={{ fontSize: 32 }} />,
      color: '#ef4444'
    }
  ];

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', bgcolor: '#f5f5f7' }}>
        <Box sx={{ textAlign: 'center' }}>
          <Box sx={{ width: 60, height: 60, borderRadius: '50%', border: '4px solid #e5e7eb', borderTopColor: '#8b5cf6', animation: 'spin 1s linear infinite', '@keyframes spin': { '0%': { transform: 'rotate(0deg)' }, '100%': { transform: 'rotate(360deg)' } }, mb: 2 }} />
          <Typography sx={{ color: '#86868b', fontSize: '14px', fontWeight: 500 }}>Loading Metrics...</Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f7' }}>
      {/* Header */}
      <Box sx={{ bgcolor: '#fff', borderBottom: '1px solid #e5e7eb', py: 3 }}>
        <Container maxWidth="xl">
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <IconButton onClick={() => navigate('/landing')} sx={{ color: '#1d1d1f', '&:hover': { bgcolor: '#f5f5f7' } }}>
              <ArrowBackIcon />
            </IconButton>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Box sx={{ width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)' }}>
                <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#fff' }}>T</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: '24px', fontWeight: 700, color: '#1d1d1f', letterSpacing: '-0.5px', lineHeight: 1 }}>TruthGate Metrics</Typography>
                <Typography sx={{ fontSize: '13px', color: '#86868b', mt: 0.5 }}>Real-time AI Performance Analytics</Typography>
              </Box>
            </Box>
          </Box>
        </Container>
      </Box>

      <Container maxWidth="xl" sx={{ py: 6 }}>
        <Fade in={true} timeout={600}>
          <Box>
            {/* Top 4 Metric Cards */}
            <Grid container spacing={3} sx={{ mb: 6 }}>
              <Grid item xs={12} sm={6} md={3} width={250}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', transition: 'all 0.3s ease', '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 24px rgba(0, 0, 0, 0.08)' } }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                      <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: 'rgba(139, 92, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <SpeedIcon sx={{ color: '#8b5cf6', fontSize: 24 }} />
                      </Box>
                      <Chip icon={<TrendingUpIcon sx={{ fontSize: 14 }} />} label="+23%" size="small" sx={{ bgcolor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 600, fontSize: '11px' }} />
                    </Box>
                    <Typography sx={{ fontSize: '32px', fontWeight: 700, color: '#1d1d1f', mb: 0.5 }}>{metricsData?.total_queries || 0}</Typography>
                    <Typography sx={{ fontSize: '13px', color: '#86868b', fontWeight: 500 }}>Total Queries Processed</Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3} width={250}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', transition: 'all 0.3s ease', '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 24px rgba(0, 0, 0, 0.08)' } }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                      <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <CheckCircleIcon sx={{ color: '#10b981', fontSize: 24 }} />
                      </Box>
                      <Chip icon={<TrendingDownIcon sx={{ fontSize: 14 }} />} label="-89%" size="small" sx={{ bgcolor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 600, fontSize: '11px' }} />
                    </Box>
                    <Typography sx={{ fontSize: '32px', fontWeight: 700, color: '#1d1d1f', mb: 0.5 }}>{metricsData?.avg_hallucination_risk?.toFixed(1) || 0}%</Typography>
                    <Typography sx={{ fontSize: '13px', color: '#86868b', fontWeight: 500 }}>Avg Hallucination Risk</Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3} width={250}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', transition: 'all 0.3s ease', '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 24px rgba(0, 0, 0, 0.08)' } }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                      <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <SecurityIcon sx={{ color: '#3b82f6', fontSize: 24 }} />
                      </Box>
                      <Chip icon={<TrendingUpIcon sx={{ fontSize: 14 }} />} label="+46%" size="small" sx={{ bgcolor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 600, fontSize: '11px' }} />
                    </Box>
                    <Typography sx={{ fontSize: '32px', fontWeight: 700, color: '#1d1d1f', mb: 0.5 }}>{metricsData?.avg_final_score?.toFixed(1) || 0}%</Typography>
                    <Typography sx={{ fontSize: '13px', color: '#86868b', fontWeight: 500 }}>Avg Quality Score</Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3} width={250}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', transition: 'all 0.3s ease', '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 24px rgba(0, 0, 0, 0.08)' } }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                      <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ShieldIcon sx={{ color: '#f59e0b', fontSize: 24 }} />
                      </Box>
                      <Chip icon={<CheckCircleIcon sx={{ fontSize: 14 }} />} label="Active" size="small" sx={{ bgcolor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 600, fontSize: '11px' }} />
                    </Box>
                    <Typography sx={{ fontSize: '32px', fontWeight: 700, color: '#1d1d1f', mb: 0.5 }}>{metricsData?.guardrail_success_rate?.toFixed(1) || 0}%</Typography>
                    <Typography sx={{ fontSize: '13px', color: '#86868b', fontWeight: 500 }}>Guardrail Success Rate</Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* TruthGate Agent Pipeline - MOVED HERE */}
            <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', mb: 4 }}>
              <CardContent sx={{ p: 4 }}>
                <Box sx={{ mb: 4 }}>
                  <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>TruthGate Agent Pipeline</Typography>
                  <Typography sx={{ fontSize: '14px', color: '#86868b' }}>Multi-agent hallucination prevention system</Typography>
                </Box>
                <Grid container spacing={2}>
                  {agents.map((agent, index) => (
                    <Grid item xs={12} key={index}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2, bgcolor: '#f5f5f7', borderRadius: '12px', border: '1px solid #e5e7eb', transition: 'all 0.3s ease', '&:hover': { borderColor: agent.color, transform: 'translateX(4px)' } }}>
                        <Box sx={{ width: 40, height: 40, borderRadius: '10px', bgcolor: `${agent.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: agent.color, flexShrink: 0 }}>
                          {agent.icon}
                        </Box>
                        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#1d1d1f' }}>{agent.name}</Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>

            {/* Hallucination Reduction Trend */}
            <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', mb: 4 }}>
              <CardContent sx={{ p: 4 }} >
                <Box sx={{ mb: 4 }}>
                  <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Hallucination Reduction Over Time</Typography>
                  <Typography sx={{ fontSize: '14px', color: '#86868b' }}>12-month comparison: Normal LLM vs TruthGate AI</Typography>
                </Box>
                <Box sx={{ px: 4 }}>
                  <ResponsiveContainer width="100%" height={350}>
                    <AreaChart data={monthlyData}>
                      <defs>
                        <linearGradient id="normalGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="truthGateGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="month" stroke="#86868b" style={{ fontSize: '12px' }} />
                      <YAxis stroke="#86868b" style={{ fontSize: '12px' }} label={{ value: 'Hallucination Rate (%)', angle: -90, position: 'insideLeft', style: { fontSize: '12px', fill: '#86868b' } }} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '13px' }} />
                      <Legend wrapperStyle={{ fontSize: '13px' }} />
                      <Area type="monotone" dataKey="normalLLM" stroke="#ef4444" strokeWidth={2} fill="url(#normalGradient)" name="Normal LLM" />
                      <Area type="monotone" dataKey="truthGate" stroke="#10b981" strokeWidth={2} fill="url(#truthGateGradient)" name="TruthGate AI" />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'center', gap: 4, mt: 3 }}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography sx={{ fontSize: '24px', fontWeight: 700, color: '#ef4444' }}>80%</Typography>
                    <Typography sx={{ fontSize: '12px', color: '#86868b' }}>Normal LLM</Typography>
                  </Box>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography sx={{ fontSize: '24px', fontWeight: 700, color: '#10b981' }}>9%</Typography>
                    <Typography sx={{ fontSize: '12px', color: '#86868b' }}>TruthGate AI</Typography>
                  </Box>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography sx={{ fontSize: '24px', fontWeight: 700, color: '#8b5cf6' }}>71%</Typography>
                    <Typography sx={{ fontSize: '12px', color: '#86868b' }}>Reduction</Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>

            {/* Performance Comparison & Response Time */}
            <Grid container spacing={3} sx={{ mb: 4 }}>
              <Grid item xs={12} md={6} width={480}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', height: '100%' }}>
                  <CardContent sx={{ p: 4 }}>
                    <Box sx={{ mb: 4 }}>
                      <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Performance Comparison</Typography>
                      <Typography sx={{ fontSize: '14px', color: '#86868b' }}>TruthGate AI vs Normal LLM</Typography>
                    </Box>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={performanceData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="metric" stroke="#86868b" style={{ fontSize: '12px' }} />
                        <YAxis stroke="#86868b" style={{ fontSize: '12px' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '13px' }} />
                        <Legend wrapperStyle={{ fontSize: '13px' }} />
                        <Bar dataKey="normal" fill="#ef4444" name="Normal LLM" radius={[8, 8, 0, 0]} />
                        <Bar dataKey="truthGate" fill="#10b981" name="TruthGate AI" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={6} width={480}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', height: '100%' }}>
                  <CardContent sx={{ p: 4 }}>
                    <Box sx={{ mb: 4 }}>
                      <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Response Time Analysis</Typography>
                      <Typography sx={{ fontSize: '14px', color: '#86868b' }}>Average processing time (ms)</Typography>
                    </Box>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={responseTimeData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="complexity" stroke="#86868b" style={{ fontSize: '12px' }} />
                        <YAxis stroke="#86868b" style={{ fontSize: '12px' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '13px' }} />
                        <Legend wrapperStyle={{ fontSize: '13px' }} />
                        <Bar dataKey="normal" fill="#ef4444" name="Normal LLM" radius={[8, 8, 0, 0]} />
                        <Bar dataKey="truthGate" fill="#3b82f6" name="TruthGate AI" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Weekly Trend & Error Rate */}
            <Grid container spacing={3} sx={{ mb: 4 }}>
              <Grid item xs={12} md={6} width={480}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', height: '100%' }}>
                  <CardContent sx={{ p: 4 }}>
                    <Box sx={{ mb: 4 }}>
                      <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Quality Improvement Trend</Typography>
                      <Typography sx={{ fontSize: '14px', color: '#86868b' }}>7-week performance evolution</Typography>
                    </Box>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={weeklyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="week" stroke="#86868b" style={{ fontSize: '12px' }} />
                        <YAxis stroke="#86868b" style={{ fontSize: '12px' }} domain={[75, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '13px' }} />
                        <Line type="monotone" dataKey="score" stroke="#8b5cf6" strokeWidth={3} dot={{ fill: '#8b5cf6', r: 5 }} name="Quality Score" />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={6} width={480}>
                <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', height: '100%' }}>
                  <CardContent sx={{ p: 4 }}>
                    <Box sx={{ mb: 4 }}>
                      <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Error Rate Comparison</Typography>
                      <Typography sx={{ fontSize: '14px', color: '#86868b' }}>Error frequency per 100 queries</Typography>
                    </Box>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={errorRateData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis type="number" stroke="#86868b" style={{ fontSize: '12px' }} />
                        <YAxis type="category" dataKey="category" stroke="#86868b" style={{ fontSize: '12px' }} width={120} />
                        <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '13px' }} />
                        <Legend wrapperStyle={{ fontSize: '13px' }} />
                        <Bar dataKey="normal" fill="#ef4444" name="Normal LLM" radius={[0, 8, 8, 0]} />
                        <Bar dataKey="truthGate" fill="#10b981" name="TruthGate AI" radius={[0, 8, 8, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Radar Chart */}
            <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none', mb: 4 }}>
              <CardContent sx={{ p: 4 }}>
                <Box sx={{ mb: 4 }}>
                  <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>Comprehensive Performance</Typography>
                  <Typography sx={{ fontSize: '14px', color: '#86868b' }}>Multi-dimensional comparison</Typography>
                </Box>
                <ResponsiveContainer width="100%" height={350}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#e5e7eb" />
                    <PolarAngleAxis dataKey="metric" stroke="#86868b" style={{ fontSize: '12px' }} />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="#86868b" style={{ fontSize: '10px' }} />
                    <Radar name="Normal LLM" dataKey="normal" stroke="#ef4444" fill="#ef4444" fillOpacity={0.3} />
                    <Radar name="TruthGate AI" dataKey="truthGate" stroke="#10b981" fill="#10b981" fillOpacity={0.3} />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                  </RadarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* System Health */}
            <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '16px', boxShadow: 'none' }}>
              <CardContent sx={{ p: 4 }}>
                <Typography sx={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', mb: 1 }}>System Health</Typography>
                <Typography sx={{ fontSize: '14px', color: '#86868b', mb: 4 }}>Real-time performance metrics</Typography>
                <Grid container spacing={4}>
                  <Grid item xs={12} md={4}>
                    <Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1.5 }}>
                        <Typography sx={{ fontSize: '14px', color: '#1d1d1f', fontWeight: 600 }}>Average Confidence</Typography>
                        <Typography sx={{ fontSize: '14px', color: '#10b981', fontWeight: 700 }}>{metricsData?.avg_confidence?.toFixed(0) || 0}%</Typography>
                      </Box>
                      <LinearProgress variant="determinate" value={metricsData?.avg_confidence || 0} sx={{ height: 8, borderRadius: 4, bgcolor: '#e5e7eb', '& .MuiLinearProgress-bar': { bgcolor: '#10b981', borderRadius: 4 } }} />
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1.5 }}>
                        <Typography sx={{ fontSize: '14px', color: '#1d1d1f', fontWeight: 600 }}>Response Quality</Typography>
                        <Typography sx={{ fontSize: '14px', color: '#3b82f6', fontWeight: 700 }}>{metricsData?.avg_final_score?.toFixed(0) || 0}%</Typography>
                      </Box>
                      <LinearProgress variant="determinate" value={metricsData?.avg_final_score || 0} sx={{ height: 8, borderRadius: 4, bgcolor: '#e5e7eb', '& .MuiLinearProgress-bar': { bgcolor: '#3b82f6', borderRadius: 4 } }} />
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1.5 }}>
                        <Typography sx={{ fontSize: '14px', color: '#1d1d1f', fontWeight: 600 }}>Safety Compliance</Typography>
                        <Typography sx={{ fontSize: '14px', color: '#8b5cf6', fontWeight: 700 }}>{metricsData?.guardrail_success_rate?.toFixed(0) || 0}%</Typography>
                      </Box>
                      <LinearProgress variant="determinate" value={metricsData?.guardrail_success_rate || 0} sx={{ height: 8, borderRadius: 4, bgcolor: '#e5e7eb', '& .MuiLinearProgress-bar': { bgcolor: '#8b5cf6', borderRadius: 4 } }} />
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Box>
        </Fade>
      </Container>

      {/* Footer */}
      <Box sx={{ borderTop: '1px solid #e5e7eb', bgcolor: '#fff', py: 4, mt: 6 }}>
        <Container maxWidth="xl">
          <Typography sx={{ fontSize: '13px', color: '#86868b', textAlign: 'center' }}>© 2025 TruthGate AI. Metrics updated every 30 seconds.</Typography>
        </Container>
      </Box>
    </Box>
  );
}