-- M8 hardening: não existe caminho de exclusão de lançamento no app.
-- Menor superfície: revoga o delete concedido na 0013.
revoke delete on public.investor_returns from authenticated;
