-- GIN по исходным sku/model не обслуживает нормализацию разделителей.
-- Отдельные expression-индексы нужны только для точного поиска кодов.
CREATE INDEX "Product_sku_normalized_idx" ON "Product" (regexp_replace(lower("sku"), '[-[:space:]/.]', '', 'g'));
CREATE INDEX "Product_model_normalized_idx" ON "Product" (regexp_replace(lower("model"), '[-[:space:]/.]', '', 'g'));
