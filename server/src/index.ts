import { OpenRouter } from '@openrouter/sdk';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { getSystemPrompt } from './prompts';
import { MAX_TOKENS } from './constants';
import type { ClaudeTextBlock } from '@openrouter/sdk/models/claude-message.js';
import { text } from '@openrouter/sdk/lib/matchers.js';

dotenv.config();

const app = express();
app.use(express.json());

const client = new OpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});
const model = process.env.OPENROUTER_MODEL ?? 'openrouter/free';

app.post('/template', async (req: Request, res: Response) => {
  const prompt = req.body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'A prompt is required.' });
  }

  try {
    const stream = await client.responses.send({
      responsesRequest: {
        model,
        instructions: getSystemPrompt(),
        maxOutputTokens: MAX_TOKENS,
        input: prompt,
        stream: true,
      },
    });

    res.type('text/plain');
    let text = '';
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') {
        text += event.delta;
        res.write(event.delta);
      } else if (event.type === 'error') throw new Error(event.message);
      else if (event.type === 'response.failed') {
        throw new Error(event.response.error?.message ?? 'Response failed');
      } else if (event.type === 'response.incomplete') throw new Error('Response was incomplete');
      else if (event.type === 'response.completed' && !text) {
        text = event.response.outputText ?? '';
        res.write(text);
      }
    }
    if (!text) throw new Error('The model returned no text.');
    res.end();
  } catch (error) {
    console.error('Template generation failed:', error);
    if (res.headersSent) res.end();
    else res.status(500).json({ error: 'Template generation failed.' });
  }
});

app.listen(Number(process.env.PORT) || 3000);

