-- M2 Step 3/4: link the three Stripe sandbox prices (3com sandbox) to the credit packs.
update public.credit_products set stripe_price_id = 'price_1UoNZMJxr8ZMvAhD3MNeT1lv' where credits = 10;
update public.credit_products set stripe_price_id = 'price_1UoNZMJxr8ZMvAhDzwP73NYg' where credits = 45;
update public.credit_products set stripe_price_id = 'price_1UoNZNJxr8ZMvAhDPM6f4iCc' where credits = 90;
