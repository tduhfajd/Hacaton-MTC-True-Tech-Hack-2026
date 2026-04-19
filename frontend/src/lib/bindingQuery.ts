export type BindingAggregation = "count" | "sum" | "avg" | "min" | "max" | "value";

export type FilterOp = "=" | "!=" | "<" | ">" | "<=" | ">=";

export type FilterLogic = "and" | "or";

export type FilterClause = Readonly<{
  field: string;
  op: FilterOp;
  value: string | number;
}>;

export type BindingFilter = Readonly<{
  clauses: readonly FilterClause[];
  logic: FilterLogic;
}>;

export type BindingQuery = Readonly<{
  tableId: string;
  aggregation: BindingAggregation;
  field: string | null;
  filter: BindingFilter | null;
}>;

export type ParseResult =
  | { ok: true; value: BindingQuery }
  | { ok: false; error: string; position?: number };

const AGG_FNS: ReadonlySet<string> = new Set(["count", "sum", "avg", "min", "max"]);

class Parser {
  private readonly src: string;
  private pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  parse(): BindingQuery {
    this.ws();
    this.expect("{{");
    this.ws();
    this.expectLiteral("table:");
    this.ws();
    const tableId = this.ident("ожидаю tableId после table:");
    this.ws();
    this.expect(".");
    this.ws();
    const { aggregation, field } = this.aggregationOrField();
    this.ws();

    let filter: BindingFilter | null = null;
    if (this.peekKeyword("where")) {
      this.consumeKeyword("where");
      this.ws();
      filter = this.filter();
      this.ws();
    }

    this.expect("}}");
    this.ws();
    if (this.pos !== this.src.length) {
      throw this.err(`неожиданные символы после "}}"`);
    }

    return { tableId, aggregation, field, filter };
  }

  private aggregationOrField(): { aggregation: BindingAggregation; field: string | null } {
    const start = this.pos;
    const name = this.ident("ожидаю имя поля или агрегат");
    this.ws();
    if (this.peekChar() !== "(") {
      // plain field: {{table:x.MyField}}
      return { aggregation: "value", field: name };
    }
    // agg(...) form
    if (!AGG_FNS.has(name)) {
      this.pos = start;
      throw this.err(`неизвестная агрегация "${name}". Разрешено: count, sum, avg, min, max`);
    }
    this.expect("(");
    this.ws();
    if (name === "count" && this.peekChar() === ")") {
      this.expect(")");
      return { aggregation: "count", field: null };
    }
    const field = this.ident(`ожидаю имя поля внутри ${name}(...)`);
    this.ws();
    this.expect(")");
    return { aggregation: name as BindingAggregation, field };
  }

  private filter(): BindingFilter {
    const clauses: FilterClause[] = [];
    let logic: FilterLogic | null = null;

    clauses.push(this.filterClause());
    this.ws();

    while (this.peekKeyword("and") || this.peekKeyword("or")) {
      const kw = this.peekKeyword("and") ? "and" : "or";
      if (logic && logic !== kw) {
        throw this.err(
          `смешанные and/or не поддерживаются — используйте либо все and, либо все or`
        );
      }
      logic = kw;
      this.consumeKeyword(kw);
      this.ws();
      clauses.push(this.filterClause());
      this.ws();
    }

    return { clauses, logic: logic ?? "and" };
  }

  private filterClause(): FilterClause {
    const field = this.ident("ожидаю имя поля в условии");
    this.ws();
    const op = this.op();
    this.ws();
    const value = this.value();
    return { field, op, value };
  }

  private op(): FilterOp {
    // order matters: try two-char before one-char
    for (const candidate of ["!=", "<=", ">=", "=", "<", ">"] as const) {
      if (this.src.startsWith(candidate, this.pos)) {
        this.pos += candidate.length;
        return candidate;
      }
    }
    throw this.err(`ожидаю оператор сравнения (=, !=, <, >, <=, >=)`);
  }

  private value(): string | number {
    const c = this.peekChar();
    if (c === '"') return this.string();
    if (c === "-" || (c !== null && c >= "0" && c <= "9")) return this.number();
    throw this.err(`ожидаю строку в кавычках или число`);
  }

  private string(): string {
    this.expect('"');
    let out = "";
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === '"') {
        this.pos += 1;
        return out;
      }
      if (ch === "\\") {
        const next = this.src[this.pos + 1];
        if (next === undefined) throw this.err("незавершённая escape-последовательность");
        out += next;
        this.pos += 2;
        continue;
      }
      out += ch;
      this.pos += 1;
    }
    throw this.err("незакрытая строка (ожидаю `\"`)");
  }

  private number(): number {
    const start = this.pos;
    if (this.peekChar() === "-") this.pos += 1;
    while (this.pos < this.src.length && this.src[this.pos] >= "0" && this.src[this.pos] <= "9") {
      this.pos += 1;
    }
    if (this.peekChar() === ".") {
      this.pos += 1;
      const fracStart = this.pos;
      while (this.pos < this.src.length && this.src[this.pos] >= "0" && this.src[this.pos] <= "9") {
        this.pos += 1;
      }
      if (this.pos === fracStart) throw this.err("ожидаю цифры после точки");
    }
    const slice = this.src.slice(start, this.pos);
    const n = Number(slice);
    if (!Number.isFinite(n)) throw this.err(`некорректное число "${slice}"`);
    return n;
  }

  private ident(expectation: string): string {
    const start = this.pos;
    if (!this.isIdentStart(this.peekChar())) throw this.err(expectation);
    this.pos += 1;
    while (this.pos < this.src.length && this.isIdentPart(this.src[this.pos])) this.pos += 1;
    return this.src.slice(start, this.pos);
  }

  private isIdentStart(c: string | null): boolean {
    if (!c) return false;
    return /[A-Za-zА-Яа-я_]/.test(c);
  }

  private isIdentPart(c: string): boolean {
    return /[A-Za-zА-Яа-я0-9_\-]/.test(c);
  }

  private ws(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos])) this.pos += 1;
  }

  private peekChar(): string | null {
    return this.pos < this.src.length ? this.src[this.pos] : null;
  }

  private peekKeyword(kw: string): boolean {
    if (!this.src.substring(this.pos, this.pos + kw.length).toLowerCase().startsWith(kw)) {
      return false;
    }
    const after = this.src[this.pos + kw.length];
    return after === undefined || !/[A-Za-zА-Яа-я0-9_]/.test(after);
  }

  private consumeKeyword(kw: string): void {
    if (!this.peekKeyword(kw)) throw this.err(`ожидаю "${kw}"`);
    this.pos += kw.length;
  }

  private expect(literal: string): void {
    if (!this.src.startsWith(literal, this.pos)) throw this.err(`ожидаю "${literal}"`);
    this.pos += literal.length;
  }

  private expectLiteral(literal: string): void {
    // Case-sensitive, identical to expect — kept as an alias for readability.
    this.expect(literal);
  }

  private err(message: string): Error & { position: number } {
    const around = this.src.slice(Math.max(0, this.pos - 10), this.pos + 10);
    const e = new Error(`${message} @${this.pos} (…${around}…)`) as Error & { position: number };
    e.position = this.pos;
    return e;
  }
}

export function parseBinding(src: string): ParseResult {
  try {
    const value = new Parser(src).parse();
    return { ok: true, value };
  } catch (e) {
    const err = e as Error & { position?: number };
    return { ok: false, error: err.message, position: err.position };
  }
}

export function stringifyBinding(q: BindingQuery): string {
  let head: string;
  if (q.aggregation === "value") {
    head = q.field ?? "";
  } else if (q.aggregation === "count" && !q.field) {
    head = "count()";
  } else {
    head = `${q.aggregation}(${q.field ?? ""})`;
  }

  let tail = "";
  if (q.filter && q.filter.clauses.length > 0) {
    const parts = q.filter.clauses.map((c) => {
      const v = typeof c.value === "number" ? String(c.value) : `"${c.value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
      return `${c.field}${c.op}${v}`;
    });
    tail = ` where ${parts.join(` ${q.filter.logic} `)}`;
  }
  return `{{table:${q.tableId}.${head}${tail}}}`;
}
