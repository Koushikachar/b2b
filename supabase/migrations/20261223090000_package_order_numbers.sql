-- Package orders get their own number series (DPACK-100001 on), like Core and Select.
create sequence if not exists public.order_reference_seq_package start with 100001;
revoke all on sequence public.order_reference_seq_package from anon, authenticated;
update public.stores
   set order_prefix = 'DPACK', order_sequence = 'public.order_reference_seq_package'
 where slug = 'ecom-package';
