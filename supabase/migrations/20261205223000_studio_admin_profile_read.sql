grant select (unique_user_id, email, email_verified, is_locked)
  on public.studio_profiles to service_role;

grant select on public.subscriptions to service_role;
grant select, insert on public.razorpay_orders to service_role;
