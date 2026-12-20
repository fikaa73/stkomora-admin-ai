/**
 * Hvata grešku u iscrtavanju da aplikacija ne ostane prazna i nijema.
 *
 * Bez ovoga React 18 na neuhvaćenu grešku demontira cijelo stablo — korisnik
 * vidi bijel ekran, a razlog ostane samo u konzoli pregledača, gdje sekretar
 * Komore neće pogledati. Zato se greška prikazuje ljudski, sa tehničkim opisom
 * koji se može prekopirati podršci.
 *
 * Mora biti klasa: `componentDidCatch` i `getDerivedStateFromError` ne postoje
 * kao kuke (hooks), pa se granica greške u React-u 18 ne može napisati kroz
 * funkcijsku komponentu.
 */
import React from 'react';
import { Button, Collapse, Result, Typography } from 'antd';

const { Text } = Typography;

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { greska: null, stablo: '' };
  }

  static getDerivedStateFromError(greska) {
    return { greska };
  }

  componentDidCatch(greska, info) {
    // eslint-disable-next-line no-console
    console.error('Greška u iscrtavanju:', greska, info);
    this.setState({ stablo: info?.componentStack || '' });
  }

  render() {
    const { greska, stablo } = this.state;

    if (!greska) {
      return this.props.children;
    }

    // Namjerno NEMA dugmeta "Pokušaj ponovo" koje samo briše stanje granice:
    // isto stablo bi se ponovo iscrtalo i odmah puklo, pa korisnik dobije
    // treptaj umjesto rješenja. Ponuđeno je ono što stvarno mijenja stanje —
    // osvježavanje stranice i povratak na početnu.
    const opis = [String(greska?.message || greska), stablo].filter(Boolean).join('\n');

    return (
      <Result
        status="error"
        title="Došlo je do greške u aplikaciji"
        subTitle="Radnja nije dovršena. Osvježite stranicu i pokušajte ponovo; ako se greška ponovi, javite podršci tehnički opis ispod."
        extra={[
          <Button type="primary" key="osvjezi" onClick={() => window.location.reload()}>
            Osvježi stranicu
          </Button>,
          <Button key="pocetna" onClick={() => { window.location.href = '/'; }}>
            Nazad na početnu
          </Button>,
        ]}
      >
        <Collapse
          ghost
          items={[
            {
              key: 'detalji',
              label: 'Tehnički opis (za podršku)',
              children: (
                <Text code copyable={{ text: opis }} style={{ whiteSpace: 'pre-wrap' }}>
                  {opis}
                </Text>
              ),
            },
          ]}
        />
      </Result>
    );
  }
}
