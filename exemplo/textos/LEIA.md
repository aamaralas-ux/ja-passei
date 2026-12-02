Textos-fonte do exemplo. `regulamento-exemplo.txt` é fictício e virou `normas/regulamento-exemplo.json` com:

    python3 ferramentas/norma_txt_para_json.py exemplo/textos/regulamento-exemplo.txt --id regulamento-exemplo \
      --sig "Regulamento Fictício (exemplo)" --tit "Rotina de estudos – texto de demonstração, sem valor normativo" \
      --grupo Exemplo --saida exemplo/normas
