--
-- PostgreSQL database dump
--

\restrict IjTlAXe6sXleqpU8e8rrcR2GdPacvbie14WZ3vKXylUkaQYG7IS3lfvp7J4GggT

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: lab_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_categories (
    id text NOT NULL,
    "hospitalId" text NOT NULL,
    name text NOT NULL,
    description text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: lab_result_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_result_items (
    id text NOT NULL,
    "labResultId" text NOT NULL,
    parameter text NOT NULL,
    value text NOT NULL,
    "numericValue" double precision,
    unit text DEFAULT ''::text NOT NULL,
    "referenceRange" text DEFAULT ''::text NOT NULL,
    "isAbnormal" boolean DEFAULT false NOT NULL,
    "isCritical" boolean DEFAULT false NOT NULL,
    remarks text
);


--
-- Name: lab_samples; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_samples (
    id text NOT NULL,
    "customId" text,
    "hospitalId" text NOT NULL,
    "labOrderId" text NOT NULL,
    "patientId" text NOT NULL,
    "specimenType" text DEFAULT 'Blood'::text NOT NULL,
    "sampleIdentifier" text,
    "collectionNotes" text,
    "collectedBy" text,
    "collectedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status text DEFAULT 'Collected'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: medicine_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medicine_batches (
    id text NOT NULL,
    "hospitalId" text NOT NULL,
    "medicineId" text NOT NULL,
    "supplierId" text,
    "batchNumber" text NOT NULL,
    "expiryDate" text NOT NULL,
    "purchasePrice" double precision DEFAULT 0 NOT NULL,
    "sellingPrice" double precision DEFAULT 0 NOT NULL,
    "initialQuantity" integer DEFAULT 0 NOT NULL,
    "currentQuantity" integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'Active'::text NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: medicine_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medicine_categories (
    id text NOT NULL,
    "hospitalId" text NOT NULL,
    name text NOT NULL,
    description text,
    status text DEFAULT 'Active'::text NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_tokens (
    id text NOT NULL,
    "userId" text NOT NULL,
    "tokenHash" text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "usedAt" timestamp(3) without time zone,
    "isUsed" boolean DEFAULT false NOT NULL,
    "ipAddress" text DEFAULT ''::text NOT NULL,
    "userAgent" text DEFAULT ''::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: pharmacy_dispenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pharmacy_dispenses (
    id text NOT NULL,
    "customId" text,
    "hospitalId" text NOT NULL,
    "prescriptionId" text NOT NULL,
    "patientId" text NOT NULL,
    "pharmacistId" text,
    "pharmacistName" text,
    "totalAmount" double precision DEFAULT 0 NOT NULL,
    status text DEFAULT 'Completed'::text NOT NULL,
    "dispensedAt" timestamp(3) without time zone DEFAULT now() NOT NULL,
    items jsonb NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);

ALTER TABLE ONLY public.pharmacy_dispenses FORCE ROW LEVEL SECURITY;


--
-- Name: stock_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_movements (
    id text NOT NULL,
    "hospitalId" text NOT NULL,
    "medicineId" text NOT NULL,
    "batchId" text,
    "movementType" text NOT NULL,
    quantity integer NOT NULL,
    "balanceAfter" integer DEFAULT 0 NOT NULL,
    reference text,
    notes text,
    "createdBy" text,
    "createdAt" timestamp(3) without time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.stock_movements FORCE ROW LEVEL SECURITY;


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppliers (
    id text NOT NULL,
    "hospitalId" text NOT NULL,
    name text NOT NULL,
    "contactPerson" text,
    email text,
    phone text,
    address text,
    status text DEFAULT 'Active'::text NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: lab_categories lab_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_categories
    ADD CONSTRAINT lab_categories_pkey PRIMARY KEY (id);


--
-- Name: lab_result_items lab_result_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_result_items
    ADD CONSTRAINT lab_result_items_pkey PRIMARY KEY (id);


--
-- Name: lab_samples lab_samples_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_samples
    ADD CONSTRAINT lab_samples_pkey PRIMARY KEY (id);


--
-- Name: medicine_batches medicine_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_batches
    ADD CONSTRAINT medicine_batches_pkey PRIMARY KEY (id);


--
-- Name: medicine_categories medicine_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_categories
    ADD CONSTRAINT medicine_categories_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: pharmacy_dispenses pharmacy_dispenses_customId_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pharmacy_dispenses
    ADD CONSTRAINT "pharmacy_dispenses_customId_key" UNIQUE ("customId");


--
-- Name: pharmacy_dispenses pharmacy_dispenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pharmacy_dispenses
    ADD CONSTRAINT pharmacy_dispenses_pkey PRIMARY KEY (id);


--
-- Name: stock_movements stock_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);


--
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);


--
-- Name: lab_categories_hospitalId_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "lab_categories_hospitalId_name_key" ON public.lab_categories USING btree ("hospitalId", name);


--
-- Name: lab_result_items_labResultId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "lab_result_items_labResultId_idx" ON public.lab_result_items USING btree ("labResultId");


--
-- Name: lab_samples_customId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "lab_samples_customId_key" ON public.lab_samples USING btree ("customId");


--
-- Name: lab_samples_hospitalId_labOrderId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "lab_samples_hospitalId_labOrderId_idx" ON public.lab_samples USING btree ("hospitalId", "labOrderId");


--
-- Name: lab_samples_hospitalId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "lab_samples_hospitalId_status_idx" ON public.lab_samples USING btree ("hospitalId", status);


--
-- Name: medicine_batches_hospitalId_expiryDate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "medicine_batches_hospitalId_expiryDate_idx" ON public.medicine_batches USING btree ("hospitalId", "expiryDate");


--
-- Name: medicine_batches_hospitalId_medicineId_batchNumber_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "medicine_batches_hospitalId_medicineId_batchNumber_key" ON public.medicine_batches USING btree ("hospitalId", "medicineId", "batchNumber");


--
-- Name: medicine_batches_hospitalId_medicineId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "medicine_batches_hospitalId_medicineId_idx" ON public.medicine_batches USING btree ("hospitalId", "medicineId");


--
-- Name: medicine_categories_hospitalId_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "medicine_categories_hospitalId_isActive_idx" ON public.medicine_categories USING btree ("hospitalId", "isActive");


--
-- Name: medicine_categories_hospitalId_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "medicine_categories_hospitalId_name_key" ON public.medicine_categories USING btree ("hospitalId", name);


--
-- Name: password_reset_tokens_tokenHash_isUsed_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "password_reset_tokens_tokenHash_isUsed_idx" ON public.password_reset_tokens USING btree ("tokenHash", "isUsed");


--
-- Name: password_reset_tokens_tokenHash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON public.password_reset_tokens USING btree ("tokenHash");


--
-- Name: password_reset_tokens_userId_expiresAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "password_reset_tokens_userId_expiresAt_idx" ON public.password_reset_tokens USING btree ("userId", "expiresAt");


--
-- Name: pharmacy_dispenses_hospitalId_patientId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "pharmacy_dispenses_hospitalId_patientId_idx" ON public.pharmacy_dispenses USING btree ("hospitalId", "patientId");


--
-- Name: pharmacy_dispenses_hospitalId_prescriptionId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "pharmacy_dispenses_hospitalId_prescriptionId_idx" ON public.pharmacy_dispenses USING btree ("hospitalId", "prescriptionId");


--
-- Name: stock_movements_hospitalId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "stock_movements_hospitalId_createdAt_idx" ON public.stock_movements USING btree ("hospitalId", "createdAt");


--
-- Name: stock_movements_hospitalId_medicineId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "stock_movements_hospitalId_medicineId_idx" ON public.stock_movements USING btree ("hospitalId", "medicineId");


--
-- Name: suppliers_hospitalId_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "suppliers_hospitalId_isActive_idx" ON public.suppliers USING btree ("hospitalId", "isActive");


--
-- Name: suppliers_hospitalId_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "suppliers_hospitalId_name_key" ON public.suppliers USING btree ("hospitalId", name);


--
-- Name: lab_categories lab_categories_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_categories
    ADD CONSTRAINT "lab_categories_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: lab_result_items lab_result_items_labResultId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_result_items
    ADD CONSTRAINT "lab_result_items_labResultId_fkey" FOREIGN KEY ("labResultId") REFERENCES public.lab_results(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: lab_samples lab_samples_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_samples
    ADD CONSTRAINT "lab_samples_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: lab_samples lab_samples_labOrderId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_samples
    ADD CONSTRAINT "lab_samples_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES public.lab_orders(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: lab_samples lab_samples_patientId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_samples
    ADD CONSTRAINT "lab_samples_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES public.patients(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: medicine_batches medicine_batches_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_batches
    ADD CONSTRAINT "medicine_batches_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: medicine_batches medicine_batches_medicineId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_batches
    ADD CONSTRAINT "medicine_batches_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES public.medicines(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: medicine_batches medicine_batches_supplierId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_batches
    ADD CONSTRAINT "medicine_batches_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES public.suppliers(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: medicine_categories medicine_categories_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicine_categories
    ADD CONSTRAINT "medicine_categories_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: password_reset_tokens password_reset_tokens_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: pharmacy_dispenses pharmacy_dispenses_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pharmacy_dispenses
    ADD CONSTRAINT "pharmacy_dispenses_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: pharmacy_dispenses pharmacy_dispenses_patientId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pharmacy_dispenses
    ADD CONSTRAINT "pharmacy_dispenses_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES public.patients(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: pharmacy_dispenses pharmacy_dispenses_prescriptionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pharmacy_dispenses
    ADD CONSTRAINT "pharmacy_dispenses_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES public.prescriptions(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: stock_movements stock_movements_batchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT "stock_movements_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES public.medicine_batches(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: stock_movements stock_movements_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT "stock_movements_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: stock_movements stock_movements_medicineId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT "stock_movements_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES public.medicines(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: suppliers suppliers_hospitalId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT "suppliers_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES public.hospitals(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: pharmacy_dispenses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pharmacy_dispenses ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: pharmacy_dispenses tenant_isolation_pharmacy_dispenses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation_pharmacy_dispenses ON public.pharmacy_dispenses USING (((public.current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = public.current_app_hospital_id()))) WITH CHECK (((public.current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = public.current_app_hospital_id())));


--
-- Name: stock_movements tenant_isolation_stock_movements; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation_stock_movements ON public.stock_movements USING (((public.current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = public.current_app_hospital_id()))) WITH CHECK (((public.current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = public.current_app_hospital_id())));


--
-- PostgreSQL database dump complete
--

\unrestrict IjTlAXe6sXleqpU8e8rrcR2GdPacvbie14WZ3vKXylUkaQYG7IS3lfvp7J4GggT

