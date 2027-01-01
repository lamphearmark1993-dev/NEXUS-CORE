# Deploy NEXUS to Azure (Azure for Students)

## 1. Create the AI (Azure OpenAI)
1. portal.azure.com → **Create a resource** → **Azure OpenAI** (subscription: Azure for Students).
2. Region: East US 2 or Sweden Central (widest model availability). Pricing tier: Standard S0.
3. Open the resource → **Go to Azure AI Foundry** → **Deployments** → **Deploy model** → `gpt-4o-mini` (cheap; a few cents per day of normal use). Note the deployment name.
4. Resource → **Keys and Endpoint**: copy the Endpoint and Key 1.

> If Azure OpenAI isn't offered on your subscription, use **Azure AI Foundry** → Models → deploy `gpt-4o-mini`; endpoint and key work the same.

## 2. Create the web app
1. **Create a resource** → **Web App**.
2. Runtime: **Node 22 LTS**, OS: **Linux**, Plan: **Free F1** (or B1 for always-on, paid from your credit).
3. After it's created → **Settings → Environment variables**, add:
   - `NEXUS_ACCESS_KEY` = a long passphrase only you know
   - `SESSION_SECRET` = another long random string
   - `HOST` = `0.0.0.0`
   - `DATA_DIR` = `/home/data`
   - `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT` from step 1
4. **Configuration → General settings → Startup command**: `npm start`

## 3. Deploy from GitHub (automatic on every push)
0. The workflow is in `.github/workflows/azure-deploy.yml`.
1. Web app → **Overview → Download publish profile**.
2. GitHub repo → **Settings → Secrets and variables → Actions → New secret**:
   - `AZURE_WEBAPP_PUBLISH_PROFILE` = the whole file contents
3. GitHub repo → **Settings → Secrets and variables → Actions → Variables** → add `AZURE_WEBAPP_NAME` = your web app's name.
4. Push to `main` (or run the workflow from the Actions tab). The app goes live at `https://<name>.azurewebsites.net`.

## 4. Install on Android
Open `https://<name>.azurewebsites.net` in Chrome → sign in with your access key → ⋮ menu → **Install app** (or Add to Home screen).

## Cost notes
- F1 web app: free. Azure OpenAI gpt-4o-mini: pay per use from your $100 credit.
- Set a budget alert: **Cost Management → Budgets** → e.g. $20/month.
