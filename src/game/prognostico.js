/**
 * A chance de uma batalha, sempre do ponto de vista de quem olha a tela. `p` é a chance do ataque (`chanceDe` do motor);
 * quem defende vê o que falta para 100%. Quem só assiste vê a do ataque, com o nome de quem ataca.
 */
export function prognostico(p, { eu, ataca, defende, nome }) {
  if (eu != null && eu === defende) return { p: 1 - p, de: 'sua chance de se defender' };
  if (eu != null && eu === ataca) return { p, de: 'sua chance de vencer' };
  return { p, de: `chance de ${nome} vencer o ataque` };
}
