-- Branded frame for every email Brix4 queues: logo, the four pillar colours, card and footer. Same frame as the
-- sign-in emails in supabase/templates (build.mjs). What the emails say and when they are queued doesn't change.
create or replace function public.email_layout(p_body text, p_footer text default '')
returns text
language sql
immutable
set search_path = ''
as $$
  select '<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>Brix4</title></head>
<body style="margin:0;padding:0;background:#eef2f8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef2f8" style="background:#eef2f8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;text-align:left">
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="25%" height="5" bgcolor="#0b6be8" style="font-size:0;line-height:0">&nbsp;</td><td width="25%" height="5" bgcolor="#12a182" style="font-size:0;line-height:0">&nbsp;</td><td width="25%" height="5" bgcolor="#fb8a04" style="font-size:0;line-height:0">&nbsp;</td><td width="25%" height="5" bgcolor="#7440d0" style="font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td style="padding:24px 28px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><a href="https://brix4.com"><img src="https://brix4.com/brix4-mark.png" width="43" height="40" alt="" style="display:block;border:0"></a></td><td style="font-family:Arial,Helvetica,sans-serif;font-size:25px;font-weight:700;color:#0b1f3f">Brix<span style="color:#0b6be8">4</span></td></tr></table></td></tr>
<tr><td style="padding:24px 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#101828">
'
    -- Callers build their own button; swap its old look for the new one.
    || replace(p_body, 'background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600',
      'background:#183475;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:10px;font-weight:700')
    || '
</td></tr>
<tr><td bgcolor="#f7f9fc" style="padding:18px 28px;background:#f7f9fc;border-top:1px solid #e3e8f1;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#5f6c86">
<p style="margin:0">' || p_footer || '</p>
<p style="margin:10px 0 0"><a href="https://brix4.com" style="color:#183475">brix4.com</a> &nbsp;·&nbsp; <a href="mailto:support@brix4.com" style="color:#183475">support@brix4.com</a></p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>
';
$$;
