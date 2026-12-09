import type { OpLista, OpListaItem, StatusLista, TipoLista } from '../types/erp';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return currencyFormatter.format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return numberFormatter.format(value);
}

export function formatPesoEmbalagem(pesoKg: number | null | undefined): string | null {
  if (pesoKg === null || pesoKg === undefined || Number.isNaN(pesoKg) || pesoKg <= 0) {
    return null;
  }
  if (pesoKg < 1) {
    const gramas = Math.round(pesoKg * 1000);
    return `${formatNumber(gramas)} g`;
  }
  return `${formatNumber(Number(pesoKg.toFixed(3)))} kg`;
}

export function isPesavel(unidade: string | null | undefined): boolean {
  return (unidade ?? '').trim().toUpperCase() === 'KG';
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Sem compra';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeBR(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysSinceDate(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = Date.now() - parsed.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function isStalePurchase(dateStr: string | null | undefined, thresholdDays = 90): boolean {
  if (!dateStr) return true;
  const days = daysSinceDate(dateStr);
  return days === null || days > thresholdDays;
}

/**
 * Calcula nova margem projetada: (preco_rebaixa - custo_empresa) / preco_rebaixa * 100
 */
export function calcularMargemProjetada(
  precoRebaixa: number | null | undefined,
  custoEmpresa: number | null | undefined
): number | null {
  if (
    precoRebaixa === null ||
    precoRebaixa === undefined ||
    precoRebaixa <= 0 ||
    custoEmpresa === null ||
    custoEmpresa === undefined
  ) {
    return null;
  }
  return ((precoRebaixa - custoEmpresa) / precoRebaixa) * 100;
}

export interface TotaisLista {
  totalItens: number;
  totalUnidades: number;
  valorAtualTotal: number;
  valorRebaixaTotal: number;
  impactoTotal: number;
  custoTotal: number;
  margemMediaAtual: number | null;
  margemMediaProjetada: number | null;
}

export function calcularTotaisLista(itens: OpListaItem[]): TotaisLista {
  let totalUnidades = 0;
  let valorAtualTotal = 0;
  let valorRebaixaTotal = 0;
  let custoTotal = 0;

  for (const item of itens) {
    const qtd = Number(item.quantidade) || 0;
    const prAtual = Number(item.preco_atual ?? item.produto?.pr_venda ?? 0);
    const prReb = Number(item.preco_sugerido_rebaixa ?? prAtual);
    const custo = Number(item.produto?.custo_empresa ?? 0);

    totalUnidades += qtd;
    valorAtualTotal += prAtual * qtd;
    valorRebaixaTotal += prReb * qtd;
    custoTotal += custo * qtd;
  }

  const impactoTotal = valorAtualTotal - valorRebaixaTotal;
  const margemMediaAtual =
    valorAtualTotal > 0 ? ((valorAtualTotal - custoTotal) / valorAtualTotal) * 100 : null;
  const margemMediaProjetada =
    valorRebaixaTotal > 0 ? ((valorRebaixaTotal - custoTotal) / valorRebaixaTotal) * 100 : null;

  return {
    totalItens: itens.length,
    totalUnidades,
    valorAtualTotal,
    valorRebaixaTotal,
    impactoTotal,
    custoTotal,
    margemMediaAtual,
    margemMediaProjetada,
  };
}

export const TIPO_LISTA_LABELS: Record<TipoLista, string> = {
  contagem: 'Contagem de Estoque',
  rebaixa: 'Pedido de Rebaixa',
  orcamento: 'Orçamento',
  auditoria: 'Auditoria',
};

export const STATUS_LISTA_LABELS: Record<StatusLista, string> = {
  aberta: 'Aberta',
  enviada: 'Enviada',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

export function gerarResumoWhatsApp(lista: OpLista, itens: OpListaItem[]): string {
  const totais = calcularTotaisLista(itens);
  const isRebaixa = lista.tipo === 'rebaixa';
  const linhas: string[] = [];

  linhas.push(`*LAKAN OS — ${TIPO_LISTA_LABELS[lista.tipo].toUpperCase()}*`);
  linhas.push(`*Lista:* ${lista.titulo}`);
  if (lista.loja) linhas.push(`*Loja:* ${lista.loja}`);
  linhas.push(`*Status:* ${STATUS_LISTA_LABELS[lista.status]}`);
  linhas.push(`*Data:* ${new Date().toLocaleString('pt-BR')}`);
  if (lista.observacao) linhas.push(`*Obs:* ${lista.observacao}`);
  linhas.push('');
  linhas.push(`*ITENS (${itens.length} SKUs | ${formatNumber(totais.totalUnidades)} un):*`);
  linhas.push('────────────────────');

  itens.forEach((item, index) => {
    const desc = item.produto?.descricao ?? `SKU ${item.produto_codigo}`;
    const prAtual = item.preco_atual ?? item.produto?.pr_venda ?? 0;
    const prReb = item.preco_sugerido_rebaixa ?? prAtual;
    const margemProj = calcularMargemProjetada(prReb, item.produto?.custo_empresa);
    const impactoItem = (prAtual - prReb) * item.quantidade;

    linhas.push(`*${index + 1}. [${item.produto_codigo}] ${desc}*`);
    if (item.produto?.ean) {
      linhas.push(`   EAN: ${item.produto.ean}`);
    }

    if (isRebaixa) {
      linhas.push(
        `   Qtd: ${formatNumber(item.quantidade)} | Preço: ${formatCurrency(prAtual)} → *${formatCurrency(prReb)}*`
      );
      const extras: string[] = [];
      if (margemProj !== null) extras.push(`Margem: ${formatPercent(margemProj)}`);
      if (impactoItem !== 0) extras.push(`Impacto: -${formatCurrency(Math.abs(impactoItem))}`);
      if (item.data_validade) extras.push(`Val: ${formatDateBR(item.data_validade)}`);
      if (item.motivo_rebaixa) extras.push(`Motivo: ${item.motivo_rebaixa}`);
      if (extras.length > 0) linhas.push(`   ${extras.join(' | ')}`);
    } else {
      linhas.push(
        `   Qtd: *${formatNumber(item.quantidade)}* | Pr. Venda: ${formatCurrency(prAtual)} | Total: ${formatCurrency(prAtual * item.quantidade)}`
      );
    }

    if (item.observacao) {
      linhas.push(`   Obs: ${item.observacao}`);
    }
  });

  linhas.push('────────────────────');
  linhas.push(`*Total a Preço Atual:* ${formatCurrency(totais.valorAtualTotal)}`);
  if (isRebaixa) {
    linhas.push(`*Total c/ Rebaixa:* ${formatCurrency(totais.valorRebaixaTotal)}`);
    linhas.push(`*Impacto Total:* -${formatCurrency(Math.abs(totais.impactoTotal))}`);
    if (totais.margemMediaProjetada !== null) {
      linhas.push(`*Margem Média Projetada:* ${formatPercent(totais.margemMediaProjetada)}`);
    }
  }

  return linhas.join('\n');
}

export function exportarListaCSV(lista: OpLista, itens: OpListaItem[]): void {
  const headers = [
    'Codigo',
    'EAN',
    'Descricao',
    'Marca',
    'Departamento',
    'Quantidade',
    'Preco_Atual',
    'Preco_Rebaixa',
    'Custo_Empresa',
    'Margem_Projetada_%',
    'Impacto_Total_R$',
    'Motivo_Rebaixa',
    'Data_Validade',
    'Observacao',
  ];

  const escapeCsv = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val).replace(/"/g, '""');
    return /[;\n"]/.test(str) ? `"${str}"` : str;
  };

  const rows = itens.map((item) => {
    const prAtual = item.preco_atual ?? item.produto?.pr_venda ?? 0;
    const prReb = item.preco_sugerido_rebaixa ?? prAtual;
    const custo = item.produto?.custo_empresa ?? null;
    const margemProj = calcularMargemProjetada(prReb, custo);
    const impacto = (prAtual - prReb) * item.quantidade;

    return [
      item.produto_codigo,
      item.produto?.ean ?? '',
      item.produto?.descricao ?? '',
      item.produto?.marca ?? '',
      item.produto?.dpto ?? '',
      item.quantidade.toString().replace('.', ','),
      prAtual.toFixed(2).replace('.', ','),
      prReb.toFixed(2).replace('.', ','),
      custo !== null ? custo.toFixed(4).replace('.', ',') : '',
      margemProj !== null ? margemProj.toFixed(2).replace('.', ',') : '',
      impacto.toFixed(2).replace('.', ','),
      item.motivo_rebaixa ?? '',
      item.data_validade ?? '',
      item.observacao ?? '',
    ]
      .map(escapeCsv)
      .join(';');
  });

  // BOM UTF-8 para abrir com acentuação perfeita no Excel PT-BR
  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = lista.titulo
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  link.href = url;
  link.download = `lakan-os-${lista.tipo}-${slug || 'lista'}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
