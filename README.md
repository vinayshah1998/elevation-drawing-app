# Elevation Drawing Generator

Generate AI elevation drawings (front, side, back) validated for dimensional accuracy.

**How it works:**
1. Upload a product image and enter dimensions
2. OpenAI generates elevation drawings for each view
3. Claude validates that dimension labels match your inputs
4. The loop repeats until all labels are correct (up to N iterations)
5. After completion, you can request additional iterations or provide feedback

## Setup

```bash
npm install
cp .env.example .env.local
# Add your API keys to .env.local
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENAI_API_KEY` | Yes | OpenAI API key (needs image generation access) |
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key (needs Claude vision access) |
| `DEFAULT_MAX_ITERATIONS` | No | Default max iterations per view (default: 10) |

## Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy to Railway

1. Push to a GitHub repository
2. Connect to Railway
3. Set `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` in Railway environment variables
4. Railway auto-detects Next.js and deploys

## Architecture

- **Frontend**: React + Tailwind CSS (single page with 3 states: input, processing, results)
- **Backend**: Next.js API routes with SSE streaming
- **OpenAI**: `gpt-image-1` via `images.edit()` for elevation drawing generation
- **Claude**: `claude-sonnet-4-20250514` vision for dimension label validation
- **Loop**: Generate -> Validate -> Fix -> Re-validate, up to max iterations per view
- **Post-completion**: "One more iteration" and "Add feedback & regenerate" per view
