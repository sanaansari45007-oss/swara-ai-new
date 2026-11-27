export async function generateStory(rawText: string, language: string = 'Hinglish'): Promise<string> {
  const res = await fetch('/api/gemini/story', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText, language }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate story.');
  }
  return data.story;
}

export async function generateSummary(rawText: string, language: string = 'Hinglish'): Promise<string[]> {
  try {
    const res = await fetch('/api/gemini/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, language }),
    });
    const data = await res.json();
    return data.summary || [];
  } catch {
    return [
      `Overview of the lesson concepts in ${language}.`,
      "Key mechanisms and important definitions explained.",
      "Core takeaways and conclusions summarized."
    ];
  }
}

export async function generateExplanation(rawText: string, language: string = 'Hinglish'): Promise<string> {
  const res = await fetch('/api/gemini/explanation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText, language }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to analyze PDF content.');
  }
  return data.explanation;
}

export async function generateLineByLine(rawText: string, language: string = 'Hinglish') {
  try {
    const res = await fetch('/api/gemini/line-by-line', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, language }),
    });
    const data = await res.json();
    return data.breakdown || [];
  } catch {
    return [];
  }
}

export async function generateTTS(text: string, language: string = 'Hinglish', voiceTone: string = 'Storyteller'): Promise<string> {
  const res = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language, voiceTone }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate speech narration.');
  }
  return data.audioBase64;
}

export async function generateBackgroundMusic(theme: string): Promise<string | null> {
  try {
    const res = await fetch('/api/gemini/music', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    });
    const data = await res.json();
    return data.audioBase64 || null;
  } catch {
    return null;
  }
}

export async function askSwaraReply(contextText: string, userQuery: string, language: string = 'Hinglish'): Promise<string> {
  try {
    const res = await fetch('/api/gemini/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contextText, userQuery, language }),
    });
    const data = await res.json();
    return data.reply || "I'm sorry, I couldn't generate a reply right now.";
  } catch {
    return "I'm sorry, I'm having trouble connecting right now. Please try asking again!";
  }
}
