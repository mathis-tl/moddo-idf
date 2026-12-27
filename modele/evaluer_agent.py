"""Ce que vaut l'estimation que l'agent donne sur le RER B (agent/outils.py), et quand elle doit se taire.

Usage : python3 evaluer_agent.py <dossier avec fiables.csv et ecartes.csv>

Chaque incident observé est rejoué au premier relevé, puis 15, 30, 60 et 120 min après son début s'il dure
encore, avec les seuls incidents des jours précédents. Mêmes cas de test que resultats.json.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

import numpy as np

from entrainer import TEST, Data, is_rer_b
from variables import CHECKPOINTS, group_of

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "agent"))
from outils import LARGEUR_MAX, estimation  # noqa: E402

SPLITS = {"validation (juillet 2025 à juin 2026)": (datetime(2025, 7, 1), TEST),
          "test (depuis juillet 2026)": (TEST, datetime.max)}


def cases(rows, start, end):
    """(moment, temps restant réel, estimation) pour chaque incident de la période."""
    rows = rows.assign(famille=[group_of(m, t) for m, t in zip(rows.motif_initial, rows.titre_initial)])
    found = []
    for row in rows[(rows.debut >= start) & (rows.debut < end)].itertuples():
        past = rows[rows.debut < row.debut.normalize()]
        history = list(zip(past.famille, past.duree_min.round()))
        lag = max((row.premier_releve - row.debut).total_seconds() / 60, 0)
        for moment, elapsed in [("premier relevé", lag)] + [("en cours", e) for e in CHECKPOINTS]:
            if moment == "en cours" and (row.duree_min <= elapsed or lag > elapsed):
                continue
            result = estimation(history, row.famille, elapsed)
            if result:
                found.append((moment, row.duree_min - elapsed, *result[2:]))
    return found


def measure(found, width):
    """Erreur et fiabilité quand l'agent répond (fourchette d'au plus `width` min) et quand il se tait."""
    real, low, mid, high = (np.array([c[i] for c in found], float) for i in (1, 2, 3, 4))
    said = high - low <= width
    error = np.abs(mid - real)
    out = {"cas": len(found), "repond_pct": round(100 * said.mean()),
           "erreur_mediane_quand_il_repond": round(float(np.median(error[said])), 1),
           "dans_la_fourchette_pct": round(100 * np.mean(((real >= low) & (real <= high))[said])),
           "plus_long_que_la_fourchette_pct": round(100 * np.mean((real > high)[said]))}
    if (~said).any():
        out["erreur_mediane_quand_il_se_tait"] = round(float(np.median(error[~said])), 1)
    return out


def main(folder):
    kept = Data(folder).kept
    rows = kept[is_rer_b(kept)].reset_index(drop=True)
    results = {"largeur_max": LARGEUR_MAX}
    for name, (start, end) in SPLITS.items():
        found = cases(rows, start, end)
        results[name] = {
            "sans_regle": {m: measure([c for c in found if c[0] == m], np.inf)
                           for m in ("premier relevé", "en cours")},
            "seuils": {str(w): measure(found, w) for w in (90, 120, 150)}}
    text = json.dumps(results, ensure_ascii=False, indent=1)
    (HERE / "resultats_agent.json").write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main(sys.argv[1])
