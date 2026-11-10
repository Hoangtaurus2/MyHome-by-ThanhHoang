// Trang AI (giống AI_SITES trong src/modules/ai-ask.js). query: trang nhận câu hỏi qua link; autoSend: trang tự gửi khi có ?q=.
export const SITES = {
  gemini: { home: 'https://gemini.google.com/app' },
  claude: { home: 'https://claude.ai/new' },
  perplexity: { home: 'https://www.perplexity.ai/', query: 'https://www.perplexity.ai/search?q=', autoSend: true },
  deepseek: { home: 'https://chat.deepseek.com/' },
  chatgpt: { home: 'https://chatgpt.com/', query: 'https://chatgpt.com/?q=', autoSend: true },
  grok: { home: 'https://grok.com/', query: 'https://grok.com/?q=', autoSend: true }
};
