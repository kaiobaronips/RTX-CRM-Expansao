insert into public.roles (name, description) values
  ('admin','Administrador Geral'),
  ('direction','Diretoria de Expansão'),
  ('executive','Executivo da Praça')
on conflict (name) do nothing;

insert into public.products (name, code, term_days, term_label, min_investment, monthly_return_min, monthly_return_max) values
  ('Evolve','EVOLVE',60,'60 dias',5000,0.0100,0.0150),
  ('Private','PRIVATE',120,'120 dias',10000,0.0100,0.0190),
  ('Pro','PRO',365,'12 meses',10000,0.0100,0.0280),
  ('Select','SELECT',548,'18 meses',50000,0.0100,0.0350),
  ('D+2','D2',null,'Sem prazo',200000,0.0100,0.0140)
on conflict (code) do nothing;
