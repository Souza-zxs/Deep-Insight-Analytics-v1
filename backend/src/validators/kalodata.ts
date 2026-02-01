/**
 * Validadores Específicos para Kalodata
 * 
 * Define schemas Zod para validação de dados exatos do Kalodata
 * Inclui funções de conversão de strings formatadas
 */

import { z } from "zod";

/**
 * Schema para um produto individual do Kalodata
 * 
 * Valida a estrutura exata que vem do Kalodata
 * Todos os campos são opcionais para flexibilidade
 */
export const KalodataProductSchema = z.object({
  // ID único
  id: z.string().describe("ID único do produto no Kalodata"),
  
  // Informações básicas
  product_title: z.string().min(1).describe("Título do produto"),
  product_rating: z.number().min(0).max(5).describe("Rating (0-5)"),
  
  // Vendas
  sale: z.number().nonnegative().describe("Total de vendas"),
  
  // Preços (vêm como strings formatadas)
  unit_price: z.string().describe("Preço unitário (ex: R$29.39)"),
  min_real_price: z.string().optional().describe("Preço mínimo (ex: R$44.98)"),
  max_real_price: z.string().optional().describe("Preço máximo (ex: R$458.77)"),
  
  // Receita
  revenue: z.string().describe("Receita total (ex: R$2.27m)"),
  revenue_trend: z.array(z.number()).describe("Array com receita dos últimos 30 dias"),
  
  // Criadores
  creator_num: z.number().nonnegative().describe("Número de criadores"),
  creator_conversion_ratio: z.number().describe("Taxa de conversão de criadores"),
  
  // Taxas e comissões
  commission_rate: z.string().describe("Taxa de comissão (ex: 10%)"),
  revenue_grouping_rate: z.string().describe("Taxa de agrupamento (ex: 18.7%)"),
  
  // Datas
  launch_date: z.string().describe("Data de lançamento (YYYY-MM-DD)"),
  
  // Entrega
  delivery_type: z.string().describe("Tipo de entrega (local/international)"),
  
  // Flags
  is_full_service: z.number().describe("É serviço completo? (0/1)"),
  is_tokopedia: z.number().describe("É Tokopedia? (0/1)"),
  is_overseas: z.number().describe("É internacional? (0/1)"),
  
  // Categorias
  pri_cate_id: z.number().describe("ID categoria primária"),
  sec_cate_id: z.number().describe("ID categoria secundária"),
  ter_cate_id: z.number().describe("ID categoria terciária"),
  
  // GMV (Gross Merchandise Value)
  gmv_A: z.number().describe("GMV A"),
  gmv_B: z.number().describe("GMV B"),
});

/**
 * Tipo TypeScript inferido do schema
 * Representa exatamente a estrutura do Kalodata
 */
export type KalodataProduct = z.infer<typeof KalodataProductSchema>;

/**
 * Função para converter preço formatado em centavos
 * 
 * Exemplo:
 * - Entrada: "R$29.39"
 * - Saída: 2939 (centavos)
 * 
 * @param priceStr - String formatada com preço
 * @returns Preço em centavos
 */
export function parsePrice(priceStr: string): number {
  // Remove "R$" e espaços
  const cleaned = priceStr.replace("R$", "").trim();
  // Converte para float e depois para centavos
  const value = parseFloat(cleaned);
  return Math.round(value * 100);
}

/**
 * Função para converter receita formatada em centavos
 * 
 * Exemplo:
 * - Entrada: "R$2.27m"
 * - Saída: 227000000 (centavos)
 * 
 * @param revenueStr - String formatada com receita
 * @returns Receita em centavos
 */
export function parseRevenue(revenueStr: string): number {
  // Remove "R$" e espaços
  let value = revenueStr.replace("R$", "").trim();
  
  // Trata sufixos (m = milhões, k = milhares)
  if (value.endsWith("m")) {
    // Remove 'm' e converte
    value = value.slice(0, -1);
    const num = parseFloat(value);
    return Math.round(num * 1000000 * 100);
  } else if (value.endsWith("k")) {
    // Remove 'k' e converte
    value = value.slice(0, -1);
    const num = parseFloat(value);
    return Math.round(num * 1000 * 100);
  }
  
  // Sem sufixo, converte direto para centavos
  const num = parseFloat(value);
  return Math.round(num * 100);
}

/**
 * Função para converter taxa formatada em percentual
 * 
 * Exemplo:
 * - Entrada: "18.7%"
 * - Saída: 18.7
 * 
 * @param rateStr - String formatada com taxa
 * @returns Percentual como número
 */
export function parseRate(rateStr: string): number {
  return parseFloat(rateStr.replace("%", "").trim());
}

/**
 * Função auxiliar para normalizar dados do Kalodata
 * Converte strings formatadas em valores numéricos
 * 
 * @param raw - Dados brutos do Kalodata
 * @returns Dados normalizados para o schema
 */
export function normalizeKalodataProduct(raw: any): KalodataProduct {
  // Valida campos obrigatórios
  if (!raw.id) throw new Error("Campo 'id' é obrigatório");
  if (!raw.product_title) throw new Error("Campo 'product_title' é obrigatório");
  if (raw.sale === undefined) throw new Error("Campo 'sale' é obrigatório");
  if (!raw.unit_price) throw new Error("Campo 'unit_price' é obrigatório");
  if (!raw.revenue) throw new Error("Campo 'revenue' é obrigatório");
  if (!Array.isArray(raw.revenue_trend)) {
    throw new Error("Campo 'revenue_trend' deve ser um array");
  }

  // Retorna dados já no formato esperado
  // A validação Zod vai garantir que tudo está correto
  return {
    id: raw.id,
    product_title: raw.product_title,
    product_rating: raw.product_rating || 0,
    sale: raw.sale,
    unit_price: raw.unit_price,
    min_real_price: raw.min_real_price,
    max_real_price: raw.max_real_price,
    revenue: raw.revenue,
    revenue_trend: raw.revenue_trend,
    creator_num: raw.creator_num || 0,
    creator_conversion_ratio: raw.creator_conversion_ratio || 0,
    commission_rate: raw.commission_rate || "0%",
    revenue_grouping_rate: raw.revenue_grouping_rate || "0%",
    launch_date: raw.launch_date || new Date().toISOString().split("T")[0],
    delivery_type: raw.delivery_type || "local",
    is_full_service: raw.is_full_service || 0,
    is_tokopedia: raw.is_tokopedia || 0,
    is_overseas: raw.is_overseas || 0,
    pri_cate_id: raw.pri_cate_id || 0,
    sec_cate_id: raw.sec_cate_id || 0,
    ter_cate_id: raw.ter_cate_id || 0,
    gmv_A: raw.gmv_A || 0,
    gmv_B: raw.gmv_B || 0,
  };
}

/**
 * Função para validar e normalizar um produto
 * 
 * @param raw - Dados brutos do produto
 * @returns Dados validados e normalizados
 * @throws Erro se validação falhar
 */
export function validateAndNormalizeProduct(raw: any): KalodataProduct {
  // Primeiro normaliza
  const normalized = normalizeKalodataProduct(raw);
  
  // Depois valida
  return KalodataProductSchema.parse(normalized);
}

/**
 * Schema para requisição de ingestão em lote
 */
export const IngestRequestSchema = z.object({
  // Plataforma de origem dos dados
  platform: z.enum(["TIKTOK_SHOP", "KALODATA"]).describe("Plataforma de origem"),
  
  // Array de produtos
  products: z.array(KalodataProductSchema).min(1).max(10000).describe("Array de produtos"),
  
  // Metadados da ingestão
  batchId: z.string().optional().describe("ID do lote"),
  timestamp: z.number().optional().describe("Timestamp da coleta"),
  source: z.string().optional().describe("Fonte dos dados"),
});

/**
 * Tipo TypeScript para requisição de ingestão
 */
export type IngestRequest = z.infer<typeof IngestRequestSchema>;

/**
 * Função para validar requisição de ingestão
 * 
 * @param data - Dados da requisição
 * @returns Dados validados
 * @throws Erro se validação falhar
 */
export function validateIngestRequest(data: any): IngestRequest {
  return IngestRequestSchema.parse(data);
}
