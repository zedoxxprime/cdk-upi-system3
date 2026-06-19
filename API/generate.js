export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Only POST allowed' });
  }

  try {
    const body = req.body || {};
    const accessToken = body.accessToken;

    if (!accessToken) {
      return res.status(400).json({ success: false, error: 'accessToken is required' });
    }

    console.log('[API] Calling ChatGPT with token prefix:', accessToken.substring(0, 30) + '...');

    const response = await fetch('https://chatgpt.com/backend-api/payments/checkout', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Origin': 'https://chatgpt.com',
        'Referer': 'https://chatgpt.com/',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      body: JSON.stringify({
        plan_name: "chatgptplusplan",
        billing_details: {
          country: "IN",
          currency: "INR"
        },
        promo_code: null,
        cancel_url: "https://chatgpt.com/",
        checkout_ui_mode: "redirect"
      })
    });

    console.log('[API] ChatGPT response status:', response.status);

    const rawText = await response.text();
    console.log('[API] Response first 500 chars:', rawText.substring(0, 500));

    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      console.error('[API] JSON parse failed');
      return res.status(502).json({
        success: false,
        error: 'ChatGPT returned invalid response. Token may be expired or account not eligible.',
        raw: rawText.substring(0, 300)
      });
    }

    const url = data.url 
      || data.stripe_hosted_url 
      || data.checkout_url 
      || data.redirect_url 
      || data.payment_url
      || (data.next_action?.redirect_to_url?.url)
      || '';

    if (url) {
      console.log('[API] SUCCESS - URL:', url.substring(0, 100));
      return res.status(200).json({
        success: true,
        url: url,
        checkoutUrl: url,
        stripeUrl: url,
        message: 'Stripe UPI checkout URL generated successfully'
      });
    }

    // Check error cases
    if (response.status === 409 || data.code === 'already_subscribed') {
      return res.status(400).json({
        success: false,
        error: 'This account already has an active ChatGPT Plus subscription.'
      });
    }

    if (response.status === 401 || response.status === 403) {
      return res.status(400).json({
        success: false,
        error: 'Session token expired or invalid. Please refresh and get a new session from chatgpt.com/api/auth/session'
      });
    }

    console.log('[API] No URL found. Full response:', JSON.stringify(data).substring(0, 800));
    
    return res.status(400).json({
      success: false,
      error: 'Could not generate checkout URL. The account may not be eligible for the trial or region is not supported.',
      chatgptResponse: data
    });

  } catch (err) {
    console.error('[API] Server error:', err);
    return res.status(500).json({
      success: false,
      error: 'Server error: ' + err.message
    });
  }
}
