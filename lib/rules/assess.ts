import { formatWon } from '../money';
import type { AssessInput, Level, Signal } from '../types';

const RATIO_GREEN = 0.6;
const RATIO_YELLOW = 0.7;
const RECENT_TRANSFER_DAYS = 90;
const DAY_MS = 86_400_000;

const ORDER: Record<Level, number> = { red: 0, yellow: 1, info: 2, green: 3 };

export function assess(input: AssessInput): Signal[] {
  const { deposit, registry, ownerMatch, building, price, today } = input;
  const out: Signal[] = [];

  // 빚 + 보증금 비율
  const mortgageSum = registry.mortgages.reduce((sum, m) => sum + (m.maxClaim ?? 0), 0);
  const leaseSum = registry.leases.reduce((sum, l) => sum + (l.deposit ?? 0), 0);
  const debt = mortgageSum + leaseSum;
  // 금액을 못 읽은 빚이 있으면 계산한 비율은 최소값이다. 통과를 주지 않는다.
  const unread = registry.mortgages.some((m) => m.maxClaim === null) || registry.leases.some((l) => l.deposit === null);
  const debtLines = [...registry.mortgages, ...registry.leases].map((x) => x.line).filter(Boolean);
  const sumLine =
    `근저당 채권최고액 합계 ${formatWon(mortgageSum)}` +
    (registry.leases.length ? ` + 등기된 다른 세입자 보증금 ${formatWon(leaseSum)}` : '') +
    ` + 보증금 ${formatWon(deposit)}` +
    (unread ? ' (읽지 못한 금액은 빠져 있음)' : '');
  if (price) {
    const ratio = (debt + deposit) / price.value;
    const pct = Math.round(ratio * 100);
    // 면적을 모르면 큰 집 거래가 섞여 시세가 높게 나올 수 있어서 통과를 주지 않는다.
    const unsure = ratio <= RATIO_GREEN && price.areaUnknown === true;
    const level: Level = unsure || (unread && ratio <= RATIO_YELLOW) ? 'yellow' : ratio <= RATIO_GREEN ? 'green' : ratio <= RATIO_YELLOW ? 'yellow' : 'red';
    out.push({
      id: 'debtRatio',
      level,
      title: `빚+보증금이 시세의 ${pct}%${unread ? ' 이상' : ''}`,
      plain: unread && level === 'yellow'
        ? '금액을 읽지 못한 근저당이나 전세금이 있어서, 실제 빚은 계산한 것보다 더 많을 수 있어요.'
        : unsure
        ? '이 집의 면적을 몰라서 다른 면적의 거래까지 섞어 계산했어요. 실제 시세는 더 낮을 수 있어요.'
        : level === 'green'
          ? '집값에 비해 빚과 보증금 합계가 낮은 편이에요.'
          : level === 'yellow'
            ? '집값이 조금만 떨어져도 보증금을 다 돌려받기 어려울 수 있어요.'
            : '집이 경매로 넘어가면 보증금 일부를 못 돌려받을 수 있어요.',
      evidence: [
        ...debtLines,
        sumLine,
        ...(leaseSum > 0 ? ['등기된 전세권·임차권이 지워지면 이 비율은 내려가요.'] : []),
        `시세 ${formatWon(price.value)} (${price.note})`,
        ...(price.basis === 'official' ? ['기준: 공시가격 추정 (실거래가 없음)'] : []),
      ],
      todo: unread && level === 'yellow'
        ? '등기부 을구에서 금액을 직접 확인하고, 빚+보증금이 시세의 70%를 넘지 않는지 다시 계산해 보세요.'
        : unsure
        ? '동·호수를 정확히 넣어 다시 조회하거나, 부동산에서 같은 면적의 매매 시세를 확인하세요.'
        : level === 'green'
          ? '계약 직전에 등기부를 다시 떼서 새 빚이 생기지 않았는지 확인하세요.'
          : '보증금을 낮추거나 전세보증보험 가입이 되는지 먼저 확인하세요.',
    });
  } else {
    out.push({
      id: 'noPrice',
      level: 'yellow',
      title: '시세를 찾지 못했어요',
      plain: '주변 거래 기록이 없거나 조회에 실패해서 빚+보증금이 집값의 몇 %인지 계산하지 못했어요.' + (unread ? ' 금액을 읽지 못한 빚도 있으니 등기부 을구를 직접 확인하세요.' : ''),
      evidence: [...(unread || registry.leases.length ? debtLines : []), sumLine],
      todo: '부동산 여러 곳에 매매 시세를 물어보고, 빚+보증금이 시세의 70%를 넘지 않는지 직접 계산해 보세요.',
    });
  }

  // 갑구 권리 제한
  if (registry.restrictions.length) {
    const kinds = [...new Set(registry.restrictions.map((r) => r.kind))].join(', ');
    out.push({
      id: 'restriction',
      level: 'red',
      title: `${kinds} 기록이 있어요`,
      plain: '집주인의 빚 문제로 집이 묶여 있거나 처분될 수 있다는 뜻이에요.',
      evidence: registry.restrictions.map((r) => r.line),
      todo: '이 기록이 지워지기 전에는 계약하지 않는 것이 안전해요. 꼭 해야 한다면 말소를 계약 조건(특약)으로 넣으세요.',
    });
  }

  // 을구에 등기된 다른 세입자
  if (registry.leases.length) {
    const unpaid = registry.leases.some((l) => l.kind === '임차권');
    out.push({
      id: 'lease',
      level: unpaid ? 'red' : 'yellow',
      title: `${[...new Set(registry.leases.map((l) => l.kind))].join(', ')} 등기가 있어요`,
      plain: unpaid
        ? '보통 보증금을 돌려받지 못한 세입자가 하는 등기예요. 이 집주인에게 보증금을 못 받은 사람이 있을 수 있어요.'
        : '다른 세입자가 먼저 등기해 둔 권리예요. 지워지지 않으면 그 사람이 나보다 먼저 보증금을 가져가요.',
      evidence: registry.leases.map((l) => l.line).filter(Boolean),
      todo: unpaid
        ? '왜 등기됐는지, 보증금을 돌려줬는지 확인하세요. 등기가 지워지기 전에는 계약하지 않는 것이 안전해요.'
        : '잔금을 치르기 전에 등기를 지우는 조건을 특약으로 넣고, 지워졌는지 등기부를 다시 떼서 확인하세요.',
    });
  }

  if (!building) {
    out.push({
      id: 'violation',
      level: 'yellow',
      title: '건축물대장을 확인하지 못했어요',
      plain: '건물 용도와 위반건축물 여부를 자동으로 확인하지 못했어요.',
      evidence: ['건축물대장 자동 조회 실패 또는 정보 없음'],
      todo: '정부24에서 건축물대장을 떼서 용도가 주택인지, 상단에 "위반건축물" 표시가 있는지 확인하세요.',
    });
  }

  if (building) {
    // 위반건축물
    if (building.isViolation === true) {
      out.push({
        id: 'violation',
        level: 'red',
        title: '위반건축물로 등록돼 있어요',
        plain: '불법 증축 등이 있어서 전세보증보험 가입이나 전세대출이 거절될 수 있어요.',
        evidence: ['건축물대장: 위반건축물 표시'],
        todo: '보증보험·대출이 되는지 먼저 확인하고, 안 되면 계약을 다시 생각해 보세요.',
      });
    } else if (building.isViolation === null) {
      out.push({
        id: 'violation',
        level: 'yellow',
        title: '위반건축물 여부를 확인하지 못했어요',
        plain: '자동 조회로는 위반건축물인지 알 수 없었어요.',
        evidence: ['건축물대장 자동 조회 결과에 위반 여부 없음'],
        todo: '정부24에서 건축물대장을 떼서 상단에 "위반건축물" 표시가 있는지 확인하세요.',
      });
    }

    // 용도
    if (building.isOfficetel) {
      out.push({
        id: 'officetel',
        level: 'info',
        title: '오피스텔이에요',
        plain: '서류상 업무시설이라 주거용으로 쓰는지에 따라 전입신고·보증보험이 달라져요.',
        evidence: [`건축물대장 용도: ${building.usage}`],
        todo: '전입신고가 가능한지, 집주인이 주거용으로 신고했는지 계약 전에 물어보세요.',
      });
    } else if (!/주택|아파트|다세대|연립|다가구/.test(building.usage)) {
      out.push({
        id: 'nonResidential',
        level: 'yellow',
        title: '주택이 아닌 용도예요',
        plain: '서류상 주택이 아니라서 전세대출이나 보증보험이 안 될 수 있어요.',
        evidence: [`건축물대장 용도: ${building.usage}`],
        todo: '전세대출·보증보험 가능 여부를 은행과 보증기관에 먼저 확인하세요.',
      });
    }

    if (building.isMultiFamily) {
      out.push({
        id: 'multiFamily',
        level: 'yellow',
        title: '다가구주택이에요',
        plain: '먼저 들어온 다른 세입자들의 보증금은 등기부에 나오지 않아서, 실제 빚이 더 클 수 있어요.',
        evidence: [`건축물대장 용도: ${building.usage}`],
        todo: '집주인에게 다른 세입자 보증금 합계를 묻고, 주민센터에서 확정일자 부여현황을 확인하세요.',
      });
    }
  }

  // 최근 소유권 이전
  const latest = registry.owners.map((o) => o.acquiredAt).sort().at(-1);
  if (latest) {
    const days = Math.floor((today.getTime() - new Date(latest).getTime()) / DAY_MS);
    if (days >= 0 && days <= RECENT_TRANSFER_DAYS) {
      out.push({
        id: 'recentTransfer',
        level: 'yellow',
        title: `최근 ${days}일 안에 집주인이 바뀌었어요`,
        plain: '전세사기에서 자주 보이는 패턴이에요. 새 집주인이 보증금을 돌려줄 능력이 있는지 알기 어려워요.',
        evidence: [`현 소유자 등기 접수일: ${latest}`],
        todo: '새 집주인의 다른 보유 주택과 세금 체납 여부(국세·지방세 완납증명서)를 요청해 보세요.',
      });
    }
  }

  // 소유자 일치
  if (ownerMatch === false) {
    out.push({
      id: 'ownerMatch',
      level: 'red',
      title: '계약 상대가 집주인이 아니에요',
      plain: '입력한 이름이 등기부의 소유자와 달라요. 대리인이라면 위임 서류가 꼭 필요해요.',
      evidence: ['등기부 소유자와 입력한 이름이 다름'],
      todo: '집주인 본인과 계약하거나, 인감증명서가 붙은 위임장을 확인하고 집주인과 직접 통화하세요.',
    });
  } else if (ownerMatch === null) {
    out.push({
      id: 'ownerMatch',
      level: 'yellow',
      title: '계약 상대가 집주인인지 확인하세요',
      plain: '계약하는 사람이 등기부의 소유자와 같은 사람이어야 해요.',
      evidence: [],
      todo: '계약서의 임대인 이름을 등기부 갑구의 소유자 이름과 비교하고, 신분증도 확인하세요.',
    });
  } else {
    out.push({
      id: 'ownerMatch',
      level: 'green',
      title: '계약 상대가 등기부 소유자와 같아요',
      plain: '입력한 이름이 등기부의 소유자와 일치해요.',
      evidence: ['등기부 소유자와 입력한 이름이 같음'],
      todo: '계약 당일 신분증으로 본인인지 한 번 더 확인하세요.',
    });
  }

  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}
