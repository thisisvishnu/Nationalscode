import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  TextField,
  IconButton,
  Typography,
  Fade,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Chip,
  Link
} from '@mui/material';
import {
  Send as SendIcon,
  Stop as StopIcon,
  Menu as MenuIcon,
  Add as AddIcon,
  MoreVert as MoreVertIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  ArrowBack as ArrowBackIcon,
  Link as LinkIcon
} from '@mui/icons-material';

export default function ChatApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const domain = location.state?.domain || localStorage.getItem('selected_domain') || 'Not Selected';

  const [conversations, setConversations] = useState([
    { id: '1', title: 'New Chat', messages: [], createdAt: new Date() }
  ]);
  const [currentConversationId, setCurrentConversationId] = useState('1');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [selectedConvId, setSelectedConvId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const wsRef = useRef(null);
  const userScrolledRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const currentConversation = conversations.find(c => c.id === currentConversationId);
  const messages = currentConversation?.messages || [];

  // WebSocket connection
  useEffect(() => {
    const connectWebSocket = () => {
      const ws = new WebSocket('ws://localhost:8080/ws/chat');
      
      ws.onopen = () => {
        console.log('✅ WebSocket Connected');
        setWsConnected(true);
      };
      
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('📨 Received:', data);
        handleWebSocketMessage(data);
      };
      
      ws.onerror = (error) => {
        console.error('WebSocket Error:', error);
        setWsConnected(false);
      };
      
      ws.onclose = () => {
        console.log('WebSocket Disconnected');
        setWsConnected(false);
        setTimeout(connectWebSocket, 3000);
      };
      
      wsRef.current = ws;
    };
    
    connectWebSocket();
    
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const handleWebSocketMessage = (data) => {
    if (data.type === 'session_init') {
      setSessionId(data.session_id);
      localStorage.setItem('chat_session_id', data.session_id);
      console.log('🆔 Session ID:', data.session_id);
      return;
    }

    setConversations(prev => 
      prev.map(c => {
        if (c.id !== currentConversationId) return c;
        
        const newMessages = [...c.messages];
        const assistantIndex = newMessages.length - 1;
        
        if (data.type === 'step') {
          if (newMessages[assistantIndex] && newMessages[assistantIndex].role === 'assistant') {
            newMessages[assistantIndex] = {
              ...newMessages[assistantIndex],
              steps: [...(newMessages[assistantIndex].steps || []), {
                node: data.node,
                message: data.message
              }],
              currentStep: data.message,
              isProcessing: true
            };
          }
        } else if (data.type === 'streaming') {
          if (newMessages[assistantIndex] && newMessages[assistantIndex].role === 'assistant') {
            newMessages[assistantIndex] = {
              ...newMessages[assistantIndex],
              content: (newMessages[assistantIndex].content || '') + data.chunk,
              isStreaming: true,
              isProcessing: false
            };
          }
        } else if (data.type === 'complete') {
          if (newMessages[assistantIndex] && newMessages[assistantIndex].role === 'assistant') {
            newMessages[assistantIndex] = {
              ...newMessages[assistantIndex],
              content: data.response,
              isStreaming: false,
              isProcessing: false,
              isComplete: true,
              confidenceScore: data.confidenceScore,
              tracingLinks: data.tracingLinks,
              reasoning: data.reasoning,
              metadata: data.metadata,
              needsClarification: data.needsClarification,
              conversationCount: data.conversation_count
            };
          }
          setIsLoading(false);
        } else if (data.type === 'error') {
          if (newMessages[assistantIndex] && newMessages[assistantIndex].role === 'assistant') {
            newMessages[assistantIndex] = {
              role: 'assistant',
              content: data.content,
              isError: true,
              isComplete: true
            };
          }
          setIsLoading(false);
        }
        
        return { ...c, messages: newMessages };
      })
    );
  };

  const scrollToBottom = () => {
    if (!userScrolledRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleScroll = (e) => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const isAtBottom = Math.abs(scrollHeight - clientHeight - scrollTop) < 50;
    
    if (scrollTop < lastScrollTopRef.current && !isAtBottom) {
      userScrolledRef.current = true;
    }
    
    if (isAtBottom) {
      userScrolledRef.current = false;
    }
    
    lastScrollTopRef.current = scrollTop;
  };

  const createNewChat = () => {
    const newConv = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [],
      createdAt: new Date()
    };
    setConversations(prev => [newConv, ...prev]);
    setCurrentConversationId(newConv.id);
    setSessionId(null);
    localStorage.removeItem('chat_session_id');
  };

  const deleteConversation = (id) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    if (currentConversationId === id) {
      const remaining = conversations.filter(c => c.id !== id);
      if (remaining.length > 0) {
        setCurrentConversationId(remaining[0].id);
      } else {
        createNewChat();
      }
    }
    handleMenuClose();
  };

  const startEditTitle = (conv) => {
    setEditingId(conv.id);
    setEditTitle(conv.title);
    handleMenuClose();
  };

  const saveTitle = (id) => {
    if (editTitle.trim()) {
      setConversations(prev => 
        prev.map(c => c.id === id ? { ...c, title: editTitle.trim() } : c)
      );
    }
    setEditingId(null);
  };

  const handleMenuOpen = (e, convId) => {
    e.stopPropagation();
    setMenuAnchor(e.currentTarget);
    setSelectedConvId(convId);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setSelectedConvId(null);
  };

  const updateConversationTitle = (convId, firstMessage) => {
    const title = firstMessage.length > 30 
      ? firstMessage.substring(0, 30) + '...' 
      : firstMessage;
    
    setConversations(prev => 
      prev.map(c => c.id === convId && c.title === 'New Chat' 
        ? { ...c, title } 
        : c
      )
    );
  };

  const handleSubmit = async () => {
    if (!input.trim() || isLoading || !wsConnected || !wsRef.current) return;

    const userMessage = input.trim();
    setInput('');
    userScrolledRef.current = false;
    
    if (messages.length === 0 && userMessage) {
      updateConversationTitle(currentConversationId, userMessage);
    }

    const newUserMessage = { 
      role: 'user', 
      content: userMessage
    };

    setConversations(prev => 
      prev.map(c => c.id === currentConversationId 
        ? { ...c, messages: [...c.messages, newUserMessage] }
        : c
      )
    );

    const newAssistantMessage = { 
      role: 'assistant', 
      content: '',
      steps: [],
      currentStep: '',
      isStreaming: false,
      isProcessing: true,
      isComplete: false
    };

    setConversations(prev => 
      prev.map(c => c.id === currentConversationId 
        ? { ...c, messages: [...c.messages, newAssistantMessage] }
        : c
      )
    );

    setIsLoading(true);

    const storedSessionId = sessionId || localStorage.getItem('chat_session_id');
    wsRef.current.send(JSON.stringify({
      query: userMessage,
      session_id: storedSessionId,
      domain: domain
    }));
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Parse reference links from tracingLinks string
  const parseReferenceLinks = (tracingLinks) => {
    if (!tracingLinks) return [];
    const lines = tracingLinks.split('\n').filter(line => line.trim());
    return lines.map(line => {
      const match = line.match(/^\d+\.\s*(.+)$/);
      return match ? match[1].trim() : line.trim();
    });
  };

  return (
    <Box sx={{ display: 'flex', height: '100vh', bgcolor: '#f5f5f7' }}>
      {/* Sidebar */}
      <Drawer
        variant="persistent"
        anchor="left"
        open={sidebarOpen}
        sx={{
          width: 280,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: 280,
            bgcolor: '#fff',
            borderRight: '1px solid #e5e7eb',
            boxSizing: 'border-box',
          },
        }}
      >
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', height: '100%' }}>
          <IconButton
            onClick={createNewChat}
            sx={{
              bgcolor: '#f5f5f7',
              color: '#1d1d1f',
              borderRadius: '12px',
              mb: 3,
              py: 1.5,
              border: '1px solid #e5e7eb',
              transition: 'all 0.2s',
              '&:hover': {
                bgcolor: '#e5e7eb',
                borderColor: '#d1d5db'
              }
            }}
          >
            <AddIcon sx={{ mr: 1, fontSize: 20 }} />
            <Typography variant="body2" sx={{ flex: 1, textAlign: 'left', fontWeight: 600, fontSize: '14px' }}>
              New conversation
            </Typography>
          </IconButton>

          <List sx={{ flex: 1, overflowY: 'auto', px: 0 }}>
            {conversations.map((conv) => (
              <ListItem key={conv.id} disablePadding sx={{ mb: 1 }}>
                {editingId === conv.id ? (
                  <Box sx={{ width: '100%', px: 1 }}>
                    <TextField
                      fullWidth
                      size="small"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onBlur={() => saveTitle(conv.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveTitle(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          color: '#1d1d1f',
                          bgcolor: '#f5f5f7',
                          fontSize: '14px',
                          '& fieldset': { border: 'none' }
                        }
                      }}
                    />
                  </Box>
                ) : (
                  <ListItemButton
                    selected={conv.id === currentConversationId}
                    onClick={() => setCurrentConversationId(conv.id)}
                    sx={{
                      borderRadius: '10px',
                      color: '#86868b',
                      py: 1.5,
                      px: 2,
                      '&.Mui-selected': {
                        bgcolor: '#f5f5f7',
                        color: '#1d1d1f',
                        '&:hover': {
                          bgcolor: '#e5e7eb'
                        }
                      },
                      '&:hover': {
                        bgcolor: '#f9fafb',
                        color: '#1d1d1f'
                      },
                      display: 'flex',
                      justifyContent: 'space-between',
                      transition: 'all 0.2s'
                    }}
                  >
                    <ListItemText 
                      primary={conv.title}
                      primaryTypographyProps={{
                        sx: { 
                          fontSize: '14px',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }
                      }}
                    />
                    <IconButton
                      size="small"
                      onClick={(e) => handleMenuOpen(e, conv.id)}
                      sx={{ 
                        color: '#9ca3af',
                        opacity: 0,
                        transition: 'opacity 0.2s',
                        '.MuiListItemButton-root:hover &': {
                          opacity: 1
                        }
                      }}
                    >
                      <MoreVertIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </ListItemButton>
                )}
              </ListItem>
            ))}
          </List>
        </Box>
      </Drawer>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        PaperProps={{
          sx: {
            bgcolor: '#fff',
            color: '#1d1d1f',
            border: '1px solid #e5e7eb',
            borderRadius: '12px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)'
          }
        }}
      >
        <MenuItem 
          onClick={() => {
            const conv = conversations.find(c => c.id === selectedConvId);
            if (conv) startEditTitle(conv);
          }}
          sx={{ py: 1.5, px: 2, '&:hover': { bgcolor: '#f5f5f7' } }}
        >
          <EditIcon sx={{ mr: 1.5, fontSize: 18 }} />
          Rename
        </MenuItem>
        <MenuItem 
          onClick={() => deleteConversation(selectedConvId)}
          sx={{ py: 1.5, px: 2, color: '#ef4444', '&:hover': { bgcolor: '#fef2f2' } }}
        >
          <DeleteIcon sx={{ mr: 1.5, fontSize: 18 }} />
          Delete
        </MenuItem>
      </Menu>

      {/* Main Chat Area */}
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: 'column', 
          flex: 1,
          position: 'relative',
          ml: sidebarOpen ? 0 : 0,
          transition: 'margin 0.3s'
        }}
      >
        {/* Header with Back Button */}
        <Box 
          sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            p: 3, 
            borderBottom: '1px solid #e5e7eb',
            bgcolor: '#fff',
            justifyContent: 'space-between'
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <IconButton
              onClick={() => navigate('/landing')}
              sx={{
                color: '#1d1d1f',
                '&:hover': {
                  bgcolor: '#f5f5f7'
                }
              }}
            >
              <ArrowBackIcon />
            </IconButton>
            
            {!sidebarOpen && (
              <IconButton
                onClick={() => setSidebarOpen(true)}
                sx={{ 
                  color: '#1d1d1f',
                  '&:hover': { bgcolor: '#f5f5f7' }
                }}
              >
                <MenuIcon />
              </IconButton>
            )}
            
            <Typography 
              variant="h6" 
              sx={{ 
                color: '#1d1d1f', 
                fontWeight: 600,
                fontSize: '18px',
                letterSpacing: '-0.5px'
              }}
            >
              {currentConversation?.title || 'Chat'}
            </Typography>
          </Box>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Chip
              label={`Domain: ${domain.toUpperCase()}`}
              sx={{
                bgcolor: 'rgba(139, 92, 246, 0.1)',
                color: '#8b5cf6',
                border: '1px solid rgba(139, 92, 246, 0.2)',
                fontWeight: 600,
                fontSize: '13px'
              }}
            />

            <Chip
              icon={
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: wsConnected ? '#10b981' : '#ef4444',
                  }}
                />
              }
              label={wsConnected ? 'Connected' : 'Disconnected'}
              sx={{
                bgcolor: wsConnected ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                color: wsConnected ? '#10b981' : '#ef4444',
                border: `1px solid ${wsConnected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
                fontWeight: 600,
                fontSize: '12px'
              }}
            />
          </Box>
        </Box>

        {/* Messages Container */}
        <Box 
          ref={messagesContainerRef}
          onScroll={handleScroll}
          sx={{ 
            flex: 1, 
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            bgcolor: '#f5f5f7',
            scrollBehavior: 'smooth',
            '&::-webkit-scrollbar': {
              width: '6px'
            },
            '&::-webkit-scrollbar-track': {
              background: 'transparent'
            },
            '&::-webkit-scrollbar-thumb': {
              background: '#d1d5db',
              borderRadius: '3px',
              '&:hover': {
                background: '#9ca3af'
              }
            }
          }}
        >
          {messages.length === 0 && (
            <Box sx={{ maxWidth: '900px', mx: 'auto', width: '100%', px: 4 }}>
              <Box 
                sx={{ 
                  minHeight: '70vh',
                  display: 'flex', 
                  flexDirection: 'column',
                  alignItems: 'center', 
                  justifyContent: 'center'
                }}
              >
                <Box
                  sx={{
                    width: 80,
                    height: 80,
                    borderRadius: '20px',
                    bgcolor: 'rgba(139, 92, 246, 0.1)',
                    border: '1px solid rgba(139, 92, 246, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 4
                  }}
                >
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M2 17L12 22L22 17" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M2 12L12 17L22 12" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </Box>
                <Typography 
                  variant="h3" 
                  sx={{ 
                    fontWeight: 600,
                    color: '#1d1d1f',
                    mb: 2,
                    fontSize: '32px',
                    letterSpacing: '-1px'
                  }}
                >
                  How can I assist you today?
                </Typography>
                <Typography 
                  variant="body1" 
                  sx={{ 
                    color: '#86868b',
                    fontSize: '15px',
                    textAlign: 'center',
                    maxWidth: '500px'
                  }}
                >
                  Start a conversation by typing your question below
                </Typography>
              </Box>
            </Box>
          )}

          {messages.map((msg, idx) => (
            <Fade in={true} key={idx} timeout={300}>
              <Box
                sx={{
                  width: '100%',
                  bgcolor: msg.role === 'user' ? '#fff' : '#f5f5f7',
                  py: 5,
                  borderBottom: '1px solid #e5e7eb'
                }}
              >
                <Box sx={{ maxWidth: '900px', mx: 'auto', width: '100%', px: 4 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      gap: 4,
                      alignItems: 'flex-start'
                    }}
                  >
                    <Box
                      sx={{
                        width: 36,
                        height: 36,
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        ...(msg.role === 'user' ? {
                          background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                          boxShadow: '0 2px 8px rgba(59, 130, 246, 0.25)'
                        } : {
                          background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                          boxShadow: '0 2px 8px rgba(139, 92, 246, 0.25)'
                        })
                      }}
                    >
                      {msg.role === 'user' ? (
                        <Typography sx={{ color: '#fff', fontSize: '16px', fontWeight: 600 }}>
                          U
                        </Typography>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M2 17L12 22L22 17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M2 12L12 17L22 12" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </Box>
                    
                    <Box sx={{ flex: 1, minWidth: 0, pt: 0.5 }}>
                      {msg.steps && msg.steps.length > 0 && (
                        <Box sx={{ mb: 3 }}>
                          {msg.steps.map((step, stepIdx) => (
                            <Box 
                              key={stepIdx}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1.5,
                                mb: 1.5,
                                p: 2,
                                bgcolor: 'rgba(139, 92, 246, 0.05)',
                                border: '1px solid rgba(139, 92, 246, 0.15)',
                                borderRadius: '10px',
                                animation: 'fadeIn 0.3s ease-in',
                                '@keyframes fadeIn': {
                                  from: { opacity: 0, transform: 'translateY(-10px)' },
                                  to: { opacity: 1, transform: 'translateY(0)' }
                                }
                              }}
                            >
                              <CheckCircleIcon sx={{ fontSize: 16, color: '#8b5cf6' }} />
                              <Typography sx={{ fontSize: '13px', color: '#6b7280', fontWeight: 500 }}>
                                {step.message}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      )}
                      
                      {msg.isProcessing && !msg.content && (
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', py: 1 }}>
                          {[0, 0.2, 0.4].map((delay, i) => (
                            <Box
                              key={i}
                              sx={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                bgcolor: '#9ca3af',
                                animation: `pulse 1.4s ease-in-out ${delay}s infinite`,
                                '@keyframes pulse': {
                                  '0%, 100%': { opacity: 0.3, transform: 'scale(0.8)' },
                                  '50%': { opacity: 1, transform: 'scale(1.2)' }
                                }
                              }}
                            />
                          ))}
                        </Box>
                      )}
                      
                      {msg.content && (
                        <Typography 
                          variant="body1" 
                          sx={{ 
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            color: msg.isError ? '#ef4444' : '#1d1d1f',
                            fontSize: '15px',
                            lineHeight: 1.75,
                            fontWeight: 400,
                            letterSpacing: '0.1px'
                          }}
                        >
                          {msg.content}
                        </Typography>
                      )}
                      
                      {/* Reference Links Section */}
                      {msg.tracingLinks && msg.isComplete && (
                        <Box sx={{ mt: 3, p: 3, bgcolor: '#fff', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <LinkIcon sx={{ fontSize: 18, color: '#8b5cf6' }} />
                            <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#8b5cf6' }}>
                              Reference Sources
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {parseReferenceLinks(msg.tracingLinks).map((link, linkIdx) => {
                              const isUrl = link.startsWith('http://') || link.startsWith('https://');
                              return (
                                <Box key={linkIdx} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                  <Box sx={{ 
                                    minWidth: 6, 
                                    height: 6, 
                                    borderRadius: '50%', 
                                    bgcolor: '#8b5cf6' 
                                  }} />
                                  {isUrl ? (
                                    <Link
                                      href={link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      sx={{
                                        color: '#8b5cf6',
                                        fontSize: '13px',
                                        textDecoration: 'none',
                                        '&:hover': {
                                          textDecoration: 'underline'
                                        }
                                      }}
                                    >
                                      {link}
                                    </Link>
                                  ) : (
                                    <Typography sx={{ fontSize: '13px', color: '#6b7280' }}>
                                      {link}
                                    </Typography>
                                  )}
                                </Box>
                              );
                            })}
                          </Box>
                        </Box>
                      )}
                      
                      {msg.confidenceScore && msg.isComplete && (
                        <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                          <Chip 
                            label={`Confidence: ${msg.confidenceScore}%`}
                            size="small"
                            sx={{
                              bgcolor: 'rgba(139, 92, 246, 0.1)',
                              color: '#8b5cf6',
                              border: '1px solid rgba(139, 92, 246, 0.2)',
                              fontWeight: 600
                            }}
                          />
                          {msg.conversationCount !== undefined && (
                            <Chip 
                              label={`Conv: ${msg.conversationCount}`}
                              size="small"
                              sx={{
                                bgcolor: 'rgba(59, 130, 246, 0.1)',
                                color: '#3b82f6',
                                border: '1px solid rgba(59, 130, 246, 0.2)',
                                fontWeight: 600
                              }}
                            />
                          )}
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Fade>
          ))}

          <div ref={messagesEndRef} />
        </Box>

        {/* Input Area */}
        <Box 
          sx={{ 
            bgcolor: '#fff',
            py: 4,
            borderTop: '1px solid #e5e7eb'
          }}
        >
          <Box sx={{ maxWidth: '900px', mx: 'auto', width: '100%', px: 4 }}>
            <Box 
              sx={{ 
                display: 'flex', 
                gap: 2,
                alignItems: 'flex-end',
                bgcolor: '#f5f5f7',
                borderRadius: '16px',
                px: 3,
                py: 2,
                transition: 'all 0.2s ease',
                border: '1px solid #e5e7eb',
                '&:focus-within': {
                  bgcolor: '#fff',
                  borderColor: '#8b5cf6',
                  boxShadow: '0 0 0 3px rgba(139, 92, 246, 0.1)'
                }
              }}
            >
              <TextField
                inputRef={inputRef}
                fullWidth
                multiline
                maxRows={6}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Type your message..."
                disabled={isLoading || !wsConnected}
                variant="standard"
                InputProps={{
                  disableUnderline: true,
                  sx: {
                    fontSize: '15px',
                    lineHeight: 1.6,
                    color: '#1d1d1f',
                    py: 0.5
                  }
                }}
                sx={{
                  '& .MuiInputBase-input': {
                    '&::placeholder': {
                      color: '#9ca3af',
                      opacity: 1
                    }
                  }
                }}
              />
              
              {isLoading ? (
                <IconButton
                  onClick={() => setIsLoading(false)}
                  sx={{
                    bgcolor: '#1d1d1f',
                    color: '#fff',
                    width: 36,
                    height: 36,
                    '&:hover': {
                      bgcolor: '#000'
                    },
                    flexShrink: 0
                  }}
                >
                  <StopIcon sx={{ fontSize: 18 }} />
                </IconButton>
              ) : (
                <IconButton
                  onClick={handleSubmit}
                  disabled={!input.trim() || !wsConnected}
                  sx={{
                    bgcolor: input.trim() && wsConnected ? '#8b5cf6' : 'transparent',
                    color: input.trim() && wsConnected ? '#fff' : '#d1d5db',
                    width: 36,
                    height: 36,
                    boxShadow: input.trim() && wsConnected ? '0 2px 8px rgba(139, 92, 246, 0.25)' : 'none',
                    '&:hover': {
                      bgcolor: input.trim() && wsConnected ? '#7c3aed' : 'transparent'
                    },
                    '&.Mui-disabled': {
                      bgcolor: 'transparent',
                      color: '#d1d5db'
                    },
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                >
                  <SendIcon sx={{ fontSize: 18 }} />
                </IconButton>
              )}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
