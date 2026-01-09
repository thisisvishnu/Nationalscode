import React, { useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  TextField,
  Typography,
  Button,
  Paper,
  Chip,
  Divider,
  Collapse,
  Grid,
  Card,
  CardContent,
  IconButton
} from '@mui/material';
import {
  Bolt as BoltIcon,
  Speed as SpeedIcon,
  CheckCircle as CheckCircleIcon,
  Assessment as AssessmentIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  ShowChart as ShowChartIcon,
  ArrowBack as ArrowBackIcon
} from '@mui/icons-material';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  LineChart,
  Line,
  Area,
  AreaChart
} from 'recharts';

export default function SimulationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const domain = location.state?.domain || localStorage.getItem('selected_domain') || 'Not Selected';

  const [query, setQuery] = useState('');
  const [normalOutput, setNormalOutput] = useState(null);
  const [effectiveOutput, setEffectiveOutput] = useState(null);
  const [normalLoading, setNormalLoading] = useState(false);
  const [effectiveLoading, setEffectiveLoading] = useState(false);
  const [goldenAnswer, setGoldenAnswer] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationComplete, setEvaluationComplete] = useState(false);
  const [evaluationReport, setEvaluationReport] = useState(null);

  const normalOutputRef = useRef(null);
  const effectiveOutputRef = useRef(null);
  const goldenAnswerRef = useRef(null);
  const resultsRef = useRef(null);

  const scrollToOutput = (ref) => {
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleNormalLLM = async () => {
    if (!query.trim() || normalLoading) return;

    setNormalLoading(true);
    setNormalOutput(null);
    setEvaluationComplete(false);
    setEvaluationReport(null);
    setGoldenAnswer('');

    try {
      const response = await fetch('http://localhost:8001/normal-llm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          query: query.trim(),
          domain: domain 
        }),
      });

      if (!response.ok) {
        throw new Error('Network response was not ok');
      }

      const data = await response.json();
      
      setNormalOutput(data);
      scrollToOutput(normalOutputRef);
    } catch (error) {
      console.error('Normal LLM Error:', error);
      setNormalOutput({
        error: true,
        response: 'Failed to get response from Normal LLM',
        processingTime: 0
      });
    } finally {
      setNormalLoading(false);
    }
  };

  const handleEffectiveLLM = async () => {
    if (!query.trim() || effectiveLoading) return;

    setEffectiveLoading(true);
    setEffectiveOutput(null);
    setEvaluationComplete(false);
    setEvaluationReport(null);
    setGoldenAnswer('');

    try {
      const response = await fetch('http://localhost:8001/effective-llm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          query: query.trim(),
          domain: domain 
        }),
      });

      if (!response.ok) {
        throw new Error('Network response was not ok');
      }

      const data = await response.json();
      
      setEffectiveOutput(data);
      scrollToOutput(effectiveOutputRef);
    } catch (error) {
      console.error('Effective LLM Error:', error);
      setEffectiveOutput({
        error: true,
        response: 'Failed to get response from Effective LLM',
        processingTime: 0
      });
    } finally {
      setEffectiveLoading(false);
    }
  };

  const handleEvaluate = async () => {
    if (!goldenAnswer.trim() || evaluating) return;

    setEvaluating(true);

    try {
      const response = await fetch('http://localhost:8001/evaluate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: query.trim(),
          normalResponse: normalOutput?.response || '',
          effectiveResponse: effectiveOutput?.response || '',
          goldenAnswer: goldenAnswer.trim(),
          normalProcessingTime: normalOutput?.processingTime || 0,
          effectiveProcessingTime: effectiveOutput?.processingTime || 0,
          domain: domain
        }),
      });

      if (!response.ok) {
        throw new Error('Network response was not ok');
      }

      await response.json();
      
      const reportResponse = await fetch('http://localhost:8001/evaluation-report');
      if (reportResponse.ok) {
        const report = await reportResponse.json();
        setEvaluationReport(report);
        setEvaluationComplete(true);
        setTimeout(() => scrollToOutput(resultsRef), 300);
      }

    } catch (error) {
      console.error('Evaluation Error:', error);
      alert('Failed to complete evaluation');
    } finally {
      setEvaluating(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
    }
  };

  const showGoldenAnswerSection = normalOutput && effectiveOutput && !normalLoading && !effectiveLoading;

  const getImprovementColor = (improvement) => {
    if (improvement > 0) return '#10b981';
    if (improvement < 0) return '#ef4444';
    return '#6b7280';
  };

  const getImprovementIcon = (improvement) => {
    if (improvement > 0) return <TrendingUpIcon sx={{ fontSize: 16 }} />;
    if (improvement < 0) return <TrendingDownIcon sx={{ fontSize: 16 }} />;
    return null;
  };

  const getChartData = () => {
    if (!evaluationReport || !evaluationReport.deepeval || !evaluationReport.deepeval.comparison) return null;

    const improvements = evaluationReport.deepeval.comparison.improvements;
    
    const barData = Object.entries(improvements).map(([metric, data]) => ({
      metric: metric,
      'Without Plugin': parseFloat((data.normal_score * 100).toFixed(1)),
      'With Plugin': parseFloat((data.effective_score * 100).toFixed(1))
    }));

    const radarData = Object.entries(improvements).map(([metric, data]) => ({
      metric: metric.length > 15 ? metric.substring(0, 15) + '...' : metric,
      'Without Plugin': parseFloat((data.normal_score * 100).toFixed(1)),
      'With Plugin': parseFloat((data.effective_score * 100).toFixed(1))
    }));

    const lineData = Object.entries(improvements).map(([metric, data]) => ({
      metric: metric,
      'Without Plugin': parseFloat((data.normal_score * 100).toFixed(1)),
      'With Plugin': parseFloat((data.effective_score * 100).toFixed(1))
    }));

    const areaData = Object.entries(improvements).map(([metric, data]) => ({
      metric: metric.length > 10 ? metric.substring(0, 10) + '...' : metric,
      'Without Plugin': parseFloat((data.normal_score * 100).toFixed(1)),
      'With Plugin': parseFloat((data.effective_score * 100).toFixed(1))
    }));

    const normalSuccess = Object.entries(evaluationReport.deepeval.normal.summary)
      .filter(([_, value]) => value.success).length;
    const effectiveSuccess = Object.entries(evaluationReport.deepeval.effective.summary)
      .filter(([_, value]) => value.success).length;
    const totalMetrics = Object.keys(evaluationReport.deepeval.normal.summary).length;

    const successRateData = [
      { name: 'Without Plugin', value: normalSuccess, total: totalMetrics },
      { name: 'With Plugin', value: effectiveSuccess, total: totalMetrics }
    ];

    return { barData, radarData, lineData, areaData, successRateData };
  };

  const chartData = getChartData();

  const COLORS = {
    normal: '#6366f1',
    effective: '#8b5cf6',
    positive: '#10b981',
    negative: '#ef4444'
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#fafafa' }}>
      {/* Header */}
      <Box 
        sx={{ 
          bgcolor: '#fff',
          borderBottom: '1px solid #e5e7eb',
          position: 'sticky',
          top: 0,
          zIndex: 10,
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}
      >
        <Box sx={{ maxWidth: '1400px', mx: 'auto', px: 4, py: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <IconButton
                onClick={() => navigate('/landing')}
                sx={{
                  bgcolor: '#f3f4f6',
                  '&:hover': { bgcolor: '#e5e7eb' }
                }}
              >
                <ArrowBackIcon sx={{ color: '#374151' }} />
              </IconButton>
              
              <Box>
                <Typography 
                  variant="h5" 
                  sx={{ 
                    color: '#111827',
                    fontWeight: 700,
                    fontSize: '24px',
                    mb: 0.5
                  }}
                >
                  🔬 LLM Comparison Lab
                </Typography>
                <Typography sx={{ color: '#6b7280', fontSize: '14px' }}>
                  Compare and evaluate language model performance
                </Typography>
              </Box>
            </Box>

            <Chip
              label={`Domain: ${domain.toUpperCase()}`}
              sx={{
                bgcolor: '#ede9fe',
                color: '#7c3aed',
                fontWeight: 600,
                fontSize: '13px',
                height: '36px',
                px: 2,
                border: '1.5px solid #c4b5fd'
              }}
            />
          </Box>
        </Box>
      </Box>

      {/* Main Content */}
      <Box sx={{ maxWidth: '1400px', mx: 'auto', px: 4, py: 6 }}>
        {/* Query Input Section */}
        <Paper
          elevation={0}
          sx={{
            p: 4,
            borderRadius: '16px',
            border: '2px solid #e5e7eb',
            bgcolor: '#fff',
            mb: 4
          }}
        >
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <Typography 
              variant="h4" 
              sx={{ 
                color: '#111827',
                fontWeight: 700,
                mb: 1,
                fontSize: '28px'
              }}
            >
              Enter Your Query
            </Typography>
            <Typography 
              sx={{ 
                color: '#6b7280',
                fontSize: '15px'
              }}
            >
              Test both LLM implementations and compare their responses
            </Typography>
          </Box>

          <TextField
            fullWidth
            multiline
            maxRows={6}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Type your question or prompt here..."
            disabled={normalLoading || effectiveLoading || evaluating}
            sx={{
              mb: 3,
              '& .MuiOutlinedInput-root': {
                borderRadius: '12px',
                bgcolor: '#f9fafb',
                color: 'black',
                fontSize: '15px',
                '& input.Mui-disabled': {
                  WebkitTextFillColor: '#000000',
                  color: '#000000',
                },
                '& textarea.Mui-disabled': {
                  WebkitTextFillColor: '#000000',
                  color: '#000000',
                },

                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#8b5cf6'
                },
                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#8b5cf6',
                  borderWidth: '2px'
                }
              }
            }}
          />

          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center' }}>
            <Button
              onClick={handleNormalLLM}
              disabled={!query.trim() || normalLoading || effectiveLoading || evaluating}
              startIcon={normalLoading ? null : <SpeedIcon />}
              variant="outlined"
              sx={{
                borderColor: '#6366f1',
                color: '#6366f1',
                borderRadius: '12px',
                px: 4,
                py: 1.5,
                fontSize: '15px',
                fontWeight: 600,
                textTransform: 'none',
                borderWidth: '2px',
                minWidth: '180px',
                '&:hover': {
                  borderColor: '#4f46e5',
                  bgcolor: '#eef2ff',
                  borderWidth: '2px'
                },
                '&:disabled': {
                  borderColor: '#e5e7eb',
                  color: '#9ca3af'
                }
              }}
            >
              {normalLoading ? (
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  {[0, 0.2, 0.4].map((delay, i) => (
                    <Box
                      key={i}
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
  
                        bgcolor: '#6366f1',
                        animation: `pulse 1.4s ease-in-out ${delay}s infinite`,
                        '@keyframes pulse': {
                          '0%, 100%': { opacity: 0.3, transform: 'scale(0.8)' },
                          '50%': { opacity: 1, transform: 'scale(1.2)' }
                        }
                      }}
                    />
                  ))}
                </Box>
              ) : 'Without Plugin'}
            </Button>

            <Button
              onClick={handleEffectiveLLM}
              disabled={!query.trim() || normalLoading || effectiveLoading || evaluating}
              startIcon={effectiveLoading ? null : <BoltIcon />}
              variant="contained"
              sx={{
                bgcolor: '#8b5cf6',
                color: 'black',
                borderRadius: '12px',
                px: 4,
                py: 1.5,
                fontSize: '15px',
                fontWeight: 600,
                textTransform: 'none',
                minWidth: '180px',
                boxShadow: '0 4px 12px rgba(139, 92, 246, 0.3)',
                '&:hover': {
                  bgcolor: '#7c3aed',
                  boxShadow: '0 6px 16px rgba(139, 92, 246, 0.4)'
                },
                '&:disabled': {
                  bgcolor: '#e5e7eb',
                  color: '#9ca3af'
                }
              }}
            >
              {effectiveLoading ? (
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  {[0, 0.2, 0.4].map((delay, i) => (
                    <Box
                      key={i}
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        bgcolor: '#fff',
                        animation: `pulse 1.4s ease-in-out ${delay}s infinite`,
                        '@keyframes pulse': {
                          '0%, 100%': { opacity: 0.3, transform: 'scale(0.8)' },
                          '50%': { opacity: 1, transform: 'scale(1.2)' }
                        }
                      }}
                    />
                  ))}
                </Box>
              ) : 'With Plugin'}
            </Button>
          </Box>
        </Paper>

        {/* Results Section */}
        {(normalOutput || effectiveOutput || normalLoading || effectiveLoading) && (
          <Box sx={{ mb: 4 }}>
            <Typography 
              variant="h5" 
              sx={{ 
                color: '#111827',
                fontWeight: 700,
                mb: 3,
                fontSize: '22px'
              }}
            >
              📊 Comparison Results
            </Typography>
            
            <Grid container spacing={3}>
              {/* Normal LLM Output */}
              <Grid item xs={12} md={6}>
                <Paper
                  ref={normalOutputRef}
                  elevation={0}
                  sx={{
                    p: 3,
                    borderRadius: '16px',
                    border: '2px solid #dbeafe',
                    bgcolor: '#eff6ff',
                    minHeight: '300px'
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '10px',
                        bgcolor: '#6366f1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <SpeedIcon sx={{ color: '#fff', fontSize: 20 }} />
                    </Box>
                    <Typography 
                      sx={{ 
                        color: '#1e40af',
                        fontWeight: 700,
                        fontSize: '18px'
                      }}
                    >
                      Without Plugin
                    </Typography>
                  </Box>

                  {normalLoading && (
                    <Box sx={{ py: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {[0, 0.2, 0.4].map((delay, i) => (
                          <Box
                            key={i}
                            sx={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              bgcolor: '#6366f1',
                              animation: `pulse 1.4s ease-in-out ${delay}s infinite`
                            }}
                          />
                        ))}
                      </Box>
                      <Typography sx={{ color: '#6366f1', fontSize: '14px' }}>
                        Processing...
                      </Typography>
                    </Box>
                  )}

                  {normalOutput && (
                    <>
                      <Typography 
                        sx={{ 
                          color: normalOutput.error ? '#dc2626' : '#1f2937',
                          fontSize: '14px',
                          lineHeight: 1.7,
                          mb: 3,
                          whiteSpace: 'pre-wrap'
                        }}
                      >
                        {normalOutput.response || 'No response'}
                      </Typography>

                      {normalOutput.processingTime !== undefined && (
                        <Chip 
                          label={`⚡ ${normalOutput.processingTime}ms`}
                          size="small"
                          sx={{
                            bgcolor: '#dbeafe',
                            color: '#1e40af',
                            fontWeight: 600,
                            fontSize: '12px'
                          }}
                        />
                      )}
                    </>
                  )}
                </Paper>
              </Grid>

              {/* Effective LLM Output */}
              <Grid item xs={12} md={6}>
                <Paper
                  ref={effectiveOutputRef}
                  elevation={0}
                  sx={{
                    p: 3,
                    borderRadius: '16px',
                    border: '2px solid #e9d5ff',
                    bgcolor: '#faf5ff',
                    minHeight: '300px'
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '10px',
                        bgcolor: '#8b5cf6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <BoltIcon sx={{ color: '#fff', fontSize: 20 }} />
                    </Box>
                    <Typography 
                      sx={{ 
                        color: '#6b21a8',
                        fontWeight: 700,
                        fontSize: '18px'
                      }}
                    >
                      With Plugin
                    </Typography>
                  </Box>

                  {effectiveLoading && (
                    <Box sx={{ py: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {[0, 0.2, 0.4].map((delay, i) => (
                          <Box
                            key={i}
                            sx={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              bgcolor: '#8b5cf6',
                              animation: `pulse 1.4s ease-in-out ${delay}s infinite`
                            }}
                          />
                        ))}
                      </Box>
                      <Typography sx={{ color: '#8b5cf6', fontSize: '14px' }}>
                        Processing...
                      </Typography>
                    </Box>
                  )}

                  {effectiveOutput && (
                    <>
                      <Typography 
                        sx={{ 
                          color: effectiveOutput.error ? '#dc2626' : '#1f2937',
                          fontSize: '14px',
                          lineHeight: 1.7,
                          mb: 3,
                          whiteSpace: 'pre-wrap'
                        }}
                      >
                        {effectiveOutput.response || 'No response'}
                      </Typography>

                      {effectiveOutput.processingTime !== undefined && (
                        <Chip 
                          label={`⚡ ${effectiveOutput.processingTime}ms`}
                          size="small"
                          sx={{
                            bgcolor: '#e9d5ff',
                            color: '#6b21a8',
                            fontWeight: 600,
                            fontSize: '12px'
                          }}
                        />
                      )}
                    </>
                  )}
                </Paper>
              </Grid>
            </Grid>
          </Box>
        )}

        {/* Golden Answer Section */}
        <Collapse in={showGoldenAnswerSection}>
          <Paper
            ref={goldenAnswerRef}
            elevation={0}
            sx={{
              p: 4,
              borderRadius: '16px',
              border: '2px solid #d1fae5',
              bgcolor: '#f0fdf4',
              mb: 4
            }}
          >
            <Box sx={{ textAlign: 'center', mb: 3 }}>
              <Typography 
                variant="h5" 
                sx={{ 
                  color: '#065f46',
                  fontWeight: 700,
                  mb: 1,
                  fontSize: '22px'
                }}
              >
                ✨ Provide Golden Answer
              </Typography>
              <Typography 
                sx={{ 
                  color: '#059669',
                  fontSize: '14px'
                }}
              >
                Enter the expected correct answer for comprehensive evaluation
              </Typography>
            </Box>

            <TextField
              fullWidth
              multiline
              maxRows={8}
              value={goldenAnswer}
              onChange={(e) => setGoldenAnswer(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="Enter the golden answer (expected correct response)..."
              disabled={evaluating}
              sx={{
                mb: 3,
                '& .MuiOutlinedInput-root': {
                  borderRadius: '12px',
                  bgcolor: '#fff',
                  color: 'black',
                  fontSize: '14px',
                  '& input.Mui-disabled': {
                    WebkitTextFillColor: '#000000',
                    color: '#000000',
                  },
                  '& textarea.Mui-disabled': {
                    WebkitTextFillColor: '#000000',
                    color: '#000000',
                  },

                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#10b981'
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#10b981',
                    borderWidth: '2px'
                  }
                }
              }}
            />

            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <Button
                onClick={handleEvaluate}
                disabled={!goldenAnswer.trim() || evaluating}
                startIcon={evaluating ? null : <AssessmentIcon />}
                variant="contained"
                sx={{
                  bgcolor: '#10b981',
                  color: '#fff',
                  borderRadius: '12px',
                  px: 5,
                  py: 1.5,
                  fontSize: '15px',
                  fontWeight: 600,
                  textTransform: 'none',
                  minWidth: '200px',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                  '&:hover': {
                    bgcolor: '#059669',
                    boxShadow: '0 6px 16px rgba(16, 185, 129, 0.4)'
                  },
                  '&:disabled': {
                    bgcolor: '#e5e7eb',
                    color: '#9ca3af'
                  }
                }}
              >
                {evaluating ? (
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    {[0, 0.2, 0.4].map((delay, i) => (
                      <Box
                        key={i}
                        sx={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          bgcolor: '#fff',
                          animation: `pulse 1.4s ease-in-out ${delay}s infinite`
                        }}
                      />
                    ))}
                  </Box>
                ) : 'Evaluate & Analyze'}
              </Button>
            </Box>
          </Paper>
        </Collapse>

        {/* Evaluation Results */}
        {evaluationComplete && evaluationReport && chartData && (
          <Box ref={resultsRef}>
            {/* SECTION 1: DEEPEVAL METRICS */}
            <Paper
              elevation={0}
              sx={{
                p: 4,
                borderRadius: '16px',
                border: '2px solid #e5e7eb',
                bgcolor: '#fff',
                mb: 4
              }}
            >
              <Box sx={{ textAlign: 'center', mb: 6 }}>
                <ShowChartIcon sx={{ fontSize: 48, color: '#8b5cf6', mb: 2 }} />
                <Typography 
                  variant="h3" 
                  sx={{ 
                    color: '#111827',
                    fontWeight: 700,
                    mb: 2,
                    fontSize: '32px'
                  }}
                >
                  📊 DeepEval Quality Metrics
                </Typography>
                <Typography 
                  sx={{ 
                    color: '#6b7280',
                    fontSize: '16px',
                    mb: 2
                  }}
                >
                  LLM-as-Judge evaluation across multiple quality dimensions
                </Typography>
                <Chip 
                  label={`Query: "${evaluationReport.query_info.query.substring(0, 50)}${evaluationReport.query_info.query.length > 50 ? '...' : ''}"`}
                  sx={{
                    bgcolor: '#ede9fe',
                    color: '#7c3aed',
                    fontWeight: 600,
                    fontSize: '13px',
                    mt: 2
                  }}
                />
              </Box>

              <Grid container spacing={4}>
                {/* Score Comparison Bar Chart */}
                <Grid item xs={12} lg={6} width={520}> 
                  <Paper
                    elevation={0}
                    sx={{
                      bgcolor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      p: 3
                    }}
                  >
                    <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                      📊 Score Comparison by Metric
                    </Typography>
                    <ResponsiveContainer width="100%" height={400}>
                      <BarChart data={chartData.barData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis 
                          dataKey="metric" 
                          tick={{ fill: '#6b7280', fontSize: 11 }}
                          angle={-45}
                          textAnchor="end"
                          height={120}
                        />
                        <YAxis tick={{ fill: '#6b7280' }} domain={[0, 100]} />
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#fff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px'
                          }}
                        />
                        <Legend />
                        <Bar dataKey="Without Plugin" fill={COLORS.normal} radius={[8, 8, 0, 0]} />
                        <Bar dataKey="With Plugin" fill={COLORS.effective} radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </Paper>
                </Grid>

                {/* Radar Chart */}
                <Grid item xs={12} lg={6} width={520}>
                  <Paper
                    elevation={0}
                    sx={{
                      bgcolor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      p: 3
                    }}
                  >
                    <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                      🎯 Performance Radar
                    </Typography>
                    <ResponsiveContainer width="100%" height={400}>
                      <RadarChart data={chartData.radarData}>
                        <PolarGrid stroke="#e5e7eb" />
                        <PolarAngleAxis dataKey="metric" tick={{ fill: '#6b7280', fontSize: 11 }} />
                        <PolarRadiusAxis tick={{ fill: '#6b7280' }} domain={[0, 100]} />
                        <Radar name="Without Plugin" dataKey="Without Plugin" stroke={COLORS.normal} fill={COLORS.normal} fillOpacity={0.3} />
                        <Radar name="With Plugin" dataKey="With Plugin" stroke={COLORS.effective} fill={COLORS.effective} fillOpacity={0.3} />
                        <Legend />
                      </RadarChart>
                    </ResponsiveContainer>
                  </Paper>
                </Grid>

                {/* Line Chart */}
                <Grid item xs={12} lg={8} width={520}>
                  <Paper
                    elevation={0}
                    sx={{
                      bgcolor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      p: 3
                    }}
                  >
                    <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                      📈 Progressive Performance Analysis
                    </Typography>
                    <ResponsiveContainer width="100%" height={350}>
                      <LineChart data={chartData.lineData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis 
                          dataKey="metric" 
                          tick={{ fill: '#6b7280', fontSize: 11 }}
                          angle={-45}
                          textAnchor="end"
                          height={120}
                        />
                        <YAxis tick={{ fill: '#6b7280' }} domain={[0, 100]} />
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#fff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px'
                          }}
                        />
                        <Legend />
                        <Line 
                          type="monotone" 
                          dataKey="Without Plugin" 
                          stroke={COLORS.normal} 
                          strokeWidth={3}
                          dot={{ fill: COLORS.normal, r: 5 }}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="With Plugin" 
                          stroke={COLORS.effective} 
                          strokeWidth={3}
                          dot={{ fill: COLORS.effective, r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </Paper>
                </Grid>

                {/* Success Rate Card */}
                <Grid item xs={12} lg={4} width={520}>
                  <Paper
                    elevation={0}
                    sx={{
                      bgcolor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      p: 3,
                      height: '100%'
                    }}
                  >
                    <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                      ✅ Success Rates
                    </Typography>
                    
                    {chartData.successRateData.map((item, index) => (
                      <Box key={index} sx={{ mb: 4 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                          <Typography sx={{ color: index === 0 ? COLORS.normal : COLORS.effective, fontSize: '14px', fontWeight: 600 }}>
                            {item.name}
                          </Typography>
                          <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600 }}>
                            {item.value}/{item.total}
                          </Typography>
                        </Box>
                        <Box sx={{ 
                          width: '100%', 
                          height: 12, 
                          bgcolor: '#e5e7eb',
                          borderRadius: 2,
                          overflow: 'hidden'
                        }}>
                          <Box sx={{
                            width: `${(item.value / item.total) * 100}%`,
                            height: '100%',
                            bgcolor: index === 0 ? COLORS.normal : COLORS.effective,
                            borderRadius: 2,
                            transition: 'width 0.3s ease'
                          }} />
                        </Box>
                        <Typography sx={{ color: '#6b7280', fontSize: '12px', mt: 1 }}>
                          {((item.value / item.total) * 100).toFixed(1)}% metrics passed
                        </Typography>
                      </Box>
                    ))}

                    <Divider sx={{ my: 3 }} />

                    <Box>
                      <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                        Processing Time
                      </Typography>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography sx={{ color: COLORS.normal, fontSize: '13px' }}>
                          Without Plugin
                        </Typography>
                        <Typography sx={{ color: '#111827', fontSize: '13px', fontWeight: 600 }}>
                          {evaluationReport.deepeval.normal.processing_time_ms?.toFixed(2)}ms
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography sx={{ color: COLORS.effective, fontSize: '13px' }}>
                          With Plugin
                        </Typography>
                        <Typography sx={{ color: '#111827', fontSize: '13px', fontWeight: 600 }}>
                          {evaluationReport.deepeval.effective.processing_time_ms?.toFixed(2)}ms
                        </Typography>
                      </Box>
                    </Box>
                  </Paper>
                </Grid>

                {/* Area Chart */}
                <Grid item xs={12} width={520}>
                  <Paper
                    elevation={0}
                    sx={{
                      bgcolor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      p: 3
                    }}
                  >
                    <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                      📉 Coverage Analysis
                    </Typography>
                    <ResponsiveContainer width="100%" height={300}>
                      <AreaChart data={chartData.areaData}>
                        <defs>
                          <linearGradient id="colorNormal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={COLORS.normal} stopOpacity={0.8}/>
                            <stop offset="95%" stopColor={COLORS.normal} stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorEffective" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={COLORS.effective} stopOpacity={0.8}/>
                            <stop offset="95%" stopColor={COLORS.effective} stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis 
                          dataKey="metric" 
                          tick={{ fill: '#6b7280', fontSize: 12 }}
                        />
                        <YAxis tick={{ fill: '#6b7280' }} domain={[0, 100]} />
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#fff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px'
                          }}
                        />
                        <Legend />
                        <Area 
                          type="monotone" 
                          dataKey="Without Plugin" 
                          stroke={COLORS.normal} 
                          fillOpacity={1} 
                          fill="url(#colorNormal)" 
                        />
                        <Area 
                          type="monotone" 
                          dataKey="With Plugin" 
                          stroke={COLORS.effective} 
                          fillOpacity={1} 
                          fill="url(#colorEffective)" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </Paper>
                </Grid>

                {/* Detailed Metrics Cards */}
                <Grid item xs={12}>
                  <Typography sx={{ color: '#111827', fontSize: '20px', fontWeight: 700, mb: 3 }}>
                    📋 Detailed Metric Breakdown
                  </Typography>
                  <Grid container spacing={3}>
                    {Object.entries(evaluationReport.deepeval.comparison.improvements).map(([metric, data], index) => (
                      <Grid item xs={12} sm={6} md={4} key={index} width={250}>
                        <Card
                          sx={{
                            bgcolor: '#fff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '12px',
                            transition: 'all 0.3s',
                            '&:hover': {
                              transform: 'translateY(-4px)',
                              boxShadow: '0 12px 24px rgba(0,0,0,0.1)',
                              borderColor: '#c4b5fd'
                            }
                          }}
                        >
                          <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600 }}>
                                {metric}
                              </Typography>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                {getImprovementIcon(data.improvement)}
                                <Typography 
                                  sx={{ 
                                    color: getImprovementColor(data.improvement), 
                                    fontSize: '12px', 
                                    fontWeight: 600 
                                  }}
                                >
                                  {data.improvement_percentage > 0 ? '+' : ''}{data.improvement_percentage.toFixed(1)}%
                                </Typography>
                              </Box>
                            </Box>

                            <Box sx={{ mb: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '11px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '11px', fontWeight: 600 }}>
                                  {(data.normal_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ 
                                width: '100%', 
                                height: 6, 
                                bgcolor: '#dbeafe',
                                borderRadius: 1 
                              }}>
                                <Box sx={{
                                  width: `${data.normal_score * 100}%`,
                                  height: '100%',
                                  bgcolor: COLORS.normal,
                                  borderRadius: 1
                                }} />
                              </Box>
                            </Box>

                            <Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '11px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '11px', fontWeight: 600 }}>
                                  {(data.effective_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ 
                                width: '100%', 
                                height: 6, 
                                bgcolor: '#e9d5ff',
                                borderRadius: 1 
                              }}>
                                <Box sx={{
                                  width: `${data.effective_score * 100}%`,
                                  height: '100%',
                                  bgcolor: COLORS.effective,
                                  borderRadius: 1
                                }} />
                              </Box>
                            </Box>

                            <Chip 
                              label={`Δ ${data.improvement > 0 ? '+' : ''}${data.improvement.toFixed(3)}`}
                              size="small"
                              sx={{
                                mt: 2,
                                bgcolor: `${getImprovementColor(data.improvement)}15`,
                                color: getImprovementColor(data.improvement),
                                border: `1px solid ${getImprovementColor(data.improvement)}40`,
                                fontWeight: 600,
                                fontSize: '10px'
                              }}
                            />
                          </CardContent>
                        </Card>
                      </Grid>
                    ))}
                  </Grid>
                </Grid>
              </Grid>
            </Paper>

            {/* SECTION 2: HALLUCINATION DETECTION */}
            {evaluationReport.hallucination_detection && (
              <Paper
                elevation={0}
                sx={{
                  p: 4,
                  borderRadius: '16px',
                  border: '2px solid #e5e7eb',
                  bgcolor: '#fff',
                  mb: 4
                }}
              >
                <Box sx={{ textAlign: 'center', mb: 6 }}>
                  <Typography 
                    variant="h3" 
                    sx={{ 
                      color: '#111827',
                      fontWeight: 700,
                      mb: 2,
                      fontSize: '32px'
                    }}
                  >
                    🔬 Hallucination Detection Analysis
                  </Typography>
                  <Typography 
                    sx={{ 
                      color: '#6b7280',
                      fontSize: '16px'
                    }}
                  >
                    Retrieval context quality and cosine similarity-based metrics
                  </Typography>
                </Box>

                <Grid container spacing={4}>
                  {/* Overall Risk Scores */}
                  <Grid item xs={12} md={6} width={520}>
                    <Paper
                      elevation={0}
                      sx={{
                        bgcolor: '#f9fafb',
                        border: '1px solid #e5e7eb',
                        borderRadius: '12px',
                        p: 3
                      }}
                    >
                      <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                        ⚠️ Overall Hallucination Risk
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 4, justifyContent: 'center', alignItems: 'center', py: 4 }}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography sx={{ color: COLORS.normal, fontSize: '14px', mb: 2, fontWeight: 600 }}>
                            Without Plugin
                          </Typography>
                          <Box sx={{ 
                            width: 120, 
                            height: 120, 
                            borderRadius: '50%',
                            border: `8px solid ${evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'high' ? '#ef4444' : 
                              evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'medium' ? '#f59e0b' : '#10b981'}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexDirection: 'column',
                            bgcolor: '#fff'
                          }}>
                            <Typography sx={{ color: '#111827', fontSize: '28px', fontWeight: 700 }}>
                              {(evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_score * 100).toFixed(0)}
                            </Typography>
                            <Typography sx={{ color: '#6b7280', fontSize: '11px' }}>
                              Risk Score
                            </Typography>
                          </Box>
                          <Chip 
                            label={evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level.toUpperCase()}
                            size="small"
                            sx={{
                              mt: 2,
                              bgcolor: evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'high' ? '#fee2e2' : 
                                evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'medium' ? '#fef3c7' : '#d1fae5',
                              color: evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'high' ? '#dc2626' : 
                                evaluationReport.hallucination_detection.normal.overall_hallucination_risk?.risk_level === 'medium' ? '#d97706' : '#059669',
                              fontWeight: 600
                            }}
                          />
                        </Box>

                        <Box sx={{ textAlign: 'center' }}>
                          <Typography sx={{ color: COLORS.effective, fontSize: '14px', mb: 2, fontWeight: 600 }}>
                            With Plugin
                          </Typography>
                          <Box sx={{ 
                            width: 120, 
                            height: 120, 
                            borderRadius: '50%',
                            border: `8px solid ${evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'high' ? '#ef4444' : 
                              evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'medium' ? '#f59e0b' : '#10b981'}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexDirection: 'column',
                            bgcolor: '#fff'
                          }}>
                            <Typography sx={{ color: '#111827', fontSize: '28px', fontWeight: 700 }}>
                              {(evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_score * 100).toFixed(0)}
                            </Typography>
                            <Typography sx={{ color: '#6b7280', fontSize: '11px' }}>
                              Risk Score
                            </Typography>
                          </Box>
                          <Chip 
                            label={evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level.toUpperCase()}
                            size="small"
                            sx={{
                              mt: 2,
                              bgcolor: evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'high' ? '#fee2e2' : 
                                evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'medium' ? '#fef3c7' : '#d1fae5',
                              color: evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'high' ? '#dc2626' : 
                                evaluationReport.hallucination_detection.effective.overall_hallucination_risk?.risk_level === 'medium' ? '#d97706' : '#059669',
                              fontWeight: 600
                            }}
                          />
                        </Box>
                      </Box>
                    </Paper>
                  </Grid>

                  {/* Hallucination Metrics Chart */}
                  <Grid item xs={12} md={6} width={520}>
                    <Paper
                      elevation={0}
                      sx={{
                        bgcolor: '#f9fafb',
                        border: '1px solid #e5e7eb',
                        borderRadius: '12px',
                        p: 3
                      }}
                    >
                      <Typography sx={{ color: '#111827', fontSize: '18px', fontWeight: 700, mb: 3 }}>
                        📊 Hallucination Metrics Comparison
                      </Typography>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={Object.entries(evaluationReport.hallucination_detection.comparison.improvements || {}).map(([metric, data]) => ({
                          metric: metric.replace(/_/g, ' '),
                          'Without Plugin': parseFloat((data.normal_score * 100).toFixed(1)),
                          'With Plugin': parseFloat((data.effective_score * 100).toFixed(1))
                        }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis 
                            dataKey="metric" 
                            tick={{ fill: '#6b7280', fontSize: 10 }}
                            angle={-45}
                            textAnchor="end"
                            height={100}
                          />
                          <YAxis tick={{ fill: '#6b7280' }} domain={[0, 100]} />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: '#fff',
                              border: '1px solid #e5e7eb',
                              borderRadius: '8px'
                            }}
                          />
                          <Legend />
                          <Bar dataKey="Without Plugin" fill={COLORS.normal} radius={[8, 8, 0, 0]} />
                          <Bar dataKey="With Plugin" fill={COLORS.effective} radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </Paper>
                  </Grid>

                  {/* Detailed Hallucination Metrics */}
                  <Grid item xs={12}>
                    <Typography sx={{ color: '#111827', fontSize: '20px', fontWeight: 700, mb: 3 }}>
                      🔍 Detailed Hallucination Metrics
                    </Typography>
                    <Grid container spacing={3}>
                      {evaluationReport.hallucination_detection.normal.relevancy && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Relevancy
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.relevancy.relevancy_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.relevancy.relevancy_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}

                      {evaluationReport.hallucination_detection.normal.faithfulness && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Faithfulness
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.faithfulness.faithfulness_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.faithfulness.faithfulness_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}

                      {evaluationReport.hallucination_detection.normal.source_grounding && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Source Grounding
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.source_grounding.max_grounding_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.source_grounding.max_grounding_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}

                      {evaluationReport.hallucination_detection.normal.internal_consistency && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Internal Consistency
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.internal_consistency.internal_consistency * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.internal_consistency.internal_consistency * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}

                      {evaluationReport.hallucination_detection.normal.self_consistency && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Self Consistency
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.self_consistency.self_consistency_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.self_consistency.self_consistency_score * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}

                      {evaluationReport.hallucination_detection.normal.prompt_perturbation && (
                        <Grid item xs={12} sm={6} md={4} width={300}>
                          <Card sx={{ bgcolor: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
                            <CardContent>
                              <Typography sx={{ color: '#111827', fontSize: '14px', fontWeight: 600, mb: 2 }}>
                                Prompt Stability
                              </Typography>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography sx={{ color: COLORS.normal, fontSize: '12px' }}>Without Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.normal.prompt_perturbation.mean_similarity * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                                <Typography sx={{ color: COLORS.effective, fontSize: '12px' }}>With Plugin</Typography>
                                <Typography sx={{ color: '#111827', fontSize: '12px', fontWeight: 600 }}>
                                  {(evaluationReport.hallucination_detection.effective.prompt_perturbation.mean_similarity * 100).toFixed(1)}
                                </Typography>
                              </Box>
                              
                            </CardContent>
                          </Card>
                        </Grid>
                      )}
                    </Grid>
                  </Grid>

                  
                </Grid>
              </Paper>
            )}

            {/* Success Footer */}
            <Box sx={{ textAlign: 'center', mt: 4 }}>
              <Paper
                elevation={0}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                  px: 4,
                  py: 2,
                  borderRadius: '12px',
                  bgcolor: '#d1fae5',
                  border: '1.5px solid #10b981'
                }}
              >
                <CheckCircleIcon sx={{ color: '#059669', fontSize: 24 }} />
                <Typography sx={{ color: '#065f46', fontWeight: 600, fontSize: '14px' }}>
                  Evaluation completed successfully! Report saved to: evaluation_report.json
                </Typography>
              </Paper>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}